import { Body, Controller, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { OrderStatus, StockMovementType } from '@prisma/client';
import {
  CurrentActor,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { PrismaService } from '../../database/prisma.service';

class ShipOrderDto {
  @IsString()
  @MaxLength(80)
  carrier!: string;

  @IsString()
  @MaxLength(120)
  trackingNumber!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

class ReturnOrderDto {
  @IsOptional()
  @IsBoolean()
  restockItems = true;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

@ApiTags('Fulfilment')
@ApiBearerAuth()
@Controller('fulfilment')
@TenantScoped()
@RequirePermissions('tenant:orders:write')
export class FulfilmentController {
  constructor(private readonly prisma: PrismaService) {}

  @Patch(':orderId/ship')
  @ApiOperation({ summary: 'Record shipment carrier/tracking and transition order to SHIPPED' })
  async shipOrder(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('orderId') orderId: string,
    @Body() dto: ShipOrderDto,
  ) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, tenantId: tenant.tenantId } });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: order.id },
        data: {
          carrier: dto.carrier.trim(),
          trackingNumber: dto.trackingNumber.trim(),
          orderStatus: OrderStatus.SHIPPED,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          tenantId: tenant.tenantId,
          orderId: order.id,
          fromStatus: order.orderStatus,
          toStatus: OrderStatus.SHIPPED,
          note: dto.note?.trim() || `Shipped via ${dto.carrier} (${dto.trackingNumber})`,
          changedById: actor.id,
        },
      });

      return updated;
    });
  }

  @Post(':orderId/deliver')
  @ApiOperation({ summary: 'Mark order as DELIVERED' })
  async deliverOrder(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('orderId') orderId: string,
  ) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, tenantId: tenant.tenantId } });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: order.id },
        data: { orderStatus: OrderStatus.DELIVERED },
      });
      await tx.orderStatusHistory.create({
        data: {
          tenantId: tenant.tenantId,
          orderId: order.id,
          fromStatus: order.orderStatus,
          toStatus: OrderStatus.DELIVERED,
          note: 'Marked delivered',
          changedById: actor.id,
        },
      });
      return updated;
    });
  }

  @Post(':orderId/return')
  @ApiOperation({ summary: 'Process returned order and optionally restock inventory' })
  async returnOrder(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('orderId') orderId: string,
    @Body() dto: ReturnOrderDto,
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId: tenant.tenantId },
      include: { items: true },
    });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: order.id },
        data: { orderStatus: OrderStatus.RETURNED },
      });

      if (dto.restockItems) {
        for (const item of order.items) {
          const bal = await tx.inventoryBalance.findFirst({
            where: {
              tenantId: tenant.tenantId,
              productId: item.productId,
              variantId: item.variantId,
            },
          });
          if (bal) {
            await tx.inventoryBalance.update({
              where: { id: bal.id },
              data: { onHandQty: { increment: item.quantity }, version: { increment: 1 } },
            });
            await tx.stockMovement.create({
              data: {
                tenantId: tenant.tenantId,
                inventoryBalanceId: bal.id,
                type: StockMovementType.RETURN_RESTOCK,
                quantityDelta: item.quantity,
                referenceType: 'Order',
                referenceId: order.id,
                note: dto.note?.trim() || 'Restocked from returned order',
                performedById: actor.id,
              },
            });
          }
        }
      }

      await tx.orderStatusHistory.create({
        data: {
          tenantId: tenant.tenantId,
          orderId: order.id,
          fromStatus: order.orderStatus,
          toStatus: OrderStatus.RETURNED,
          note: dto.note?.trim() || 'Order returned',
          changedById: actor.id,
        },
      });

      return updated;
    });
  }
}
