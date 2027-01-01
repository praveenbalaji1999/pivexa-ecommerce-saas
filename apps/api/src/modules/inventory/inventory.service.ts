import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma, ReservationStatus, StockMovementType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { buildPaginatedResult, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { RealtimeEventsService } from '../realtime/realtime-events.service';
import { AdjustStockDto } from './dto/inventory.dto';

export interface ReserveItemInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly realtime?: RealtimeEventsService,
  ) {}

  async listBalances(tenantId: string, onlyLowStock = false) {
    const rows = await this.prisma.inventoryBalance.findMany({
      where: { tenantId },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            sku: true,
            status: true,
            images: {
              include: { fileAsset: { select: { storageKey: true } } },
              orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
              take: 1,
            },
          },
        },
        variant: { select: { id: true, sku: true, size: true, colour: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const mapped = rows.map((r) => {
      const availableQty = Math.max(0, r.onHandQty - r.reservedQty);
      return {
        ...r,
        availableQty,
        isLowStock: availableQty <= r.lowStockThreshold,
      };
    });

    return onlyLowStock ? mapped.filter((r) => r.isLowStock) : mapped;
  }

  async listBalancesPaginated(
    tenantId: string,
    query: PaginationQueryDto,
    onlyLowStock = false,
  ) {
    const all = await this.listBalances(tenantId, onlyLowStock);
    const term = query.search?.trim().toLowerCase();
    const filtered = term
      ? all.filter((r) => {
          const hay = [
            r.product?.name,
            r.product?.sku,
            r.variant?.sku,
            r.variant?.colour,
            r.variant?.size,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return hay.includes(term);
        })
      : all;

    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    const items = filtered.slice(start, start + query.limit);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async listMovements(tenantId: string, query: PaginationQueryDto) {
    const where: Prisma.StockMovementWhereInput = { tenantId };
    const [items, total] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where,
        include: {
          inventoryBalance: {
            include: {
              product: { select: { name: true, sku: true } },
              variant: { select: { sku: true, size: true, colour: true } },
            },
          },
        },
        orderBy: { createdAt: query.sortOrder },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.stockMovement.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async adjustStock(tenantId: string, actorId: string, dto: AdjustStockDto) {
    const existing = await this.prisma.inventoryBalance.findFirst({
      where: { id: dto.inventoryBalanceId, tenantId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'INVENTORY_BALANCE_NOT_FOUND',
        message: 'Inventory balance not found in this tenant.',
      });
    }

    let delta = dto.quantity;
    if (dto.type === StockMovementType.STOCK_IN) {
      if (dto.quantity <= 0) {
        throw new BadRequestException({ code: 'INVALID_QTY', message: 'STOCK_IN quantity must be > 0.' });
      }
      delta = Math.abs(dto.quantity);
    } else if (dto.type === StockMovementType.STOCK_OUT) {
      if (dto.quantity <= 0) {
        throw new BadRequestException({ code: 'INVALID_QTY', message: 'STOCK_OUT quantity must be > 0.' });
      }
      delta = -Math.abs(dto.quantity);
    }

    const nextOnHand = existing.onHandQty + delta;
    if (nextOnHand < existing.reservedQty || nextOnHand < 0) {
      throw new ConflictException({
        code: 'INSUFFICIENT_STOCK',
        message: `Cannot reduce on-hand stock below reserved quantity (${existing.reservedQty}).`,
      });
    }

    const updatedBalance = await this.prisma.$transaction(async (tx) => {
      // Optimistic version check prevents lost concurrent updates
      const updated = await tx.inventoryBalance.updateMany({
        where: { id: existing.id, tenantId, version: existing.version },
        data: {
          onHandQty: nextOnHand,
          version: { increment: 1 },
          ...(dto.lowStockThreshold !== undefined
            ? { lowStockThreshold: dto.lowStockThreshold }
            : {}),
        },
      });
      if (updated.count === 0) {
        throw new ConflictException({
          code: 'INVENTORY_CONCURRENT_MODIFICATION',
          message: 'Inventory was modified concurrently. Please retry.',
        });
      }

      await tx.stockMovement.create({
        data: {
          tenantId,
          inventoryBalanceId: existing.id,
          type: dto.type,
          quantityDelta: delta,
          note: dto.note?.trim(),
          performedById: actorId,
        },
      });

      return tx.inventoryBalance.findUnique({ where: { id: existing.id } });
    });

    this.realtime?.emitStockChange(tenantId, [existing.productId]);
    return updatedBalance;
  }

  /**
   * Transactional checkout stock reservation with optimistic version locking
   * to strictly prevent overselling under concurrent checkouts.
   */
  async reserveStockInTransaction(
    tx: Prisma.TransactionClient,
    tenantId: string,
    orderId: string,
    items: ReserveItemInput[],
    holdMinutes = 15,
  ): Promise<void> {
    const expiresAt = new Date(Date.now() + holdMinutes * 60 * 1000);

    for (const item of items) {
      const balance = await tx.inventoryBalance.findFirst({
        where: {
          tenantId,
          productId: item.productId,
          variantId: item.variantId ?? null,
        },
      });

      if (!balance) {
        throw new ConflictException({
          code: 'STOCK_RECORD_MISSING',
          message: 'Inventory record not found for requested item.',
        });
      }

      const available = balance.onHandQty - balance.reservedQty;
      if (available < item.quantity) {
        throw new ConflictException({
          code: 'OUT_OF_STOCK',
          message: `Insufficient stock available (requested ${item.quantity}, available ${available}).`,
        });
      }

      const locked = await tx.inventoryBalance.updateMany({
        where: {
          id: balance.id,
          tenantId,
          version: balance.version,
        },
        data: {
          reservedQty: { increment: item.quantity },
          version: { increment: 1 },
        },
      });

      if (locked.count === 0) {
        throw new ConflictException({
          code: 'STOCK_RESERVATION_CONFLICT',
          message: 'Concurrent checkout modified stock. Please retry checkout.',
        });
      }

      await tx.stockReservation.create({
        data: {
          tenantId,
          inventoryBalanceId: balance.id,
          orderId,
          quantity: item.quantity,
          status: ReservationStatus.ACTIVE,
          expiresAt,
        },
      });

      await tx.stockMovement.create({
        data: {
          tenantId,
          inventoryBalanceId: balance.id,
          type: StockMovementType.ORDER_RESERVE,
          quantityDelta: -item.quantity,
          referenceType: 'Order',
          referenceId: orderId,
          note: 'Reserved during checkout',
        },
      });
    }
  }

  async commitOrderReservationsInTransaction(
    tx: Prisma.TransactionClient,
    tenantId: string,
    orderId: string,
  ): Promise<void> {
    const activeReservations = await tx.stockReservation.findMany({
      where: { tenantId, orderId, status: ReservationStatus.ACTIVE },
    });

    for (const res of activeReservations) {
      await tx.inventoryBalance.update({
        where: { id: res.inventoryBalanceId },
        data: {
          onHandQty: { decrement: res.quantity },
          reservedQty: { decrement: res.quantity },
          version: { increment: 1 },
        },
      });
      await tx.stockReservation.update({
        where: { id: res.id },
        data: { status: ReservationStatus.COMMITTED },
      });
      await tx.stockMovement.create({
        data: {
          tenantId,
          inventoryBalanceId: res.inventoryBalanceId,
          type: StockMovementType.ORDER_COMMIT,
          quantityDelta: -res.quantity,
          referenceType: 'Order',
          referenceId: orderId,
          note: 'Committed after payment confirmation',
        },
      });
    }
  }

  async releaseOrderReservationsInTransaction(
    tx: Prisma.TransactionClient,
    tenantId: string,
    orderId: string,
    reason = 'Order cancelled / payment failed',
  ): Promise<void> {
    const activeReservations = await tx.stockReservation.findMany({
      where: { tenantId, orderId, status: ReservationStatus.ACTIVE },
    });

    for (const res of activeReservations) {
      await tx.inventoryBalance.update({
        where: { id: res.inventoryBalanceId },
        data: {
          reservedQty: { decrement: res.quantity },
          version: { increment: 1 },
        },
      });
      await tx.stockReservation.update({
        where: { id: res.id },
        data: { status: ReservationStatus.RELEASED },
      });
      await tx.stockMovement.create({
        data: {
          tenantId,
          inventoryBalanceId: res.inventoryBalanceId,
          type: StockMovementType.ORDER_RELEASE,
          quantityDelta: res.quantity,
          referenceType: 'Order',
          referenceId: orderId,
          note: reason,
        },
      });
    }
  }

  async releaseExpiredReservations(tenantId?: string) {
    const now = new Date();
    const expired = await this.prisma.stockReservation.findMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        status: ReservationStatus.ACTIVE,
        expiresAt: { lt: now },
      },
    });

    for (const res of expired) {
      await this.prisma.$transaction(async (tx) => {
        await tx.inventoryBalance.update({
          where: { id: res.inventoryBalanceId },
          data: { reservedQty: { decrement: res.quantity }, version: { increment: 1 } },
        });
        await tx.stockReservation.update({
          where: { id: res.id },
          data: { status: ReservationStatus.EXPIRED },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: res.tenantId,
            inventoryBalanceId: res.inventoryBalanceId,
            type: StockMovementType.ORDER_RELEASE,
            quantityDelta: res.quantity,
            referenceType: 'StockReservation',
            referenceId: res.id,
            note: 'Reservation expired automatically',
          },
        });
      });
    }

    return { releasedCount: expired.length };
  }
}
