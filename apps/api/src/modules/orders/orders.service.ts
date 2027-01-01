import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ActorType,
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
  Prisma,
  RefundStatus,
  ReservationStatus,
  StockMovementType,
  WebhookScope,
  WebhookStatus,
} from '@prisma/client';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { InventoryService } from '../inventory/inventory.service';
import { PaymentProvidersService } from '../payment-providers/payment-providers.service';
import { RealtimeEventsService } from '../realtime/realtime-events.service';
import {
  CreatePosSaleDto,
  CreateRefundDto,
  ListOrdersQueryDto,
  UpdateOrderStatusDto,
  VerifyStorePaymentDto,
} from './dto/orders.dto';
import { hashPassword } from '../../common/utils/crypto.util';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly paymentProviders: PaymentProvidersService,
    private readonly auditLogs: AuditLogsService,
    @Optional() private readonly realtime?: RealtimeEventsService,
  ) {}

  async createPosSale(tenantId: string, actorId: string, dto: CreatePosSaleDto) {
    // Idempotency guard for offline-first POS retries (prevents duplicate bills or double stock deduction)
    if (dto.idempotencyKey?.trim()) {
      const existingPayment = await this.prisma.storePayment.findUnique({
        where: { idempotencyKey: dto.idempotencyKey.trim() },
        include: {
          order: {
            include: {
              customer: true,
              items: true,
            },
          },
        },
      });
      if (existingPayment && existingPayment.tenantId === tenantId) {
        const storeSetting = await this.prisma.storeSetting.findUnique({ where: { tenantId } });
        return {
          alreadySynced: true,
          order: existingPayment.order,
          customer: existingPayment.order.customer,
          payment: existingPayment,
          items: existingPayment.order.items,
          store: {
            storeName: storeSetting?.storeName || 'PIVEXA Store',
            address: '',
            phone: storeSetting?.supportPhone || '',
            email: storeSetting?.supportEmail || '',
          },
        };
      }
    }

    const [tenant, storeSetting] = await Promise.all([
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, slug: true, businessName: true, addressLine1: true, city: true, state: true, phone: true },
      }),
      this.prisma.storeSetting.findUnique({ where: { tenantId } }),
    ]);

    if (!tenant) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Store tenant not found.' });
    }

    const productIds = Array.from(new Set(dto.items.map((i) => i.productId)));
    const products = await this.prisma.product.findMany({
      where: { tenantId, id: { in: productIds }, deletedAt: null },
      include: { variants: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    const defaultTaxRate = Number(storeSetting?.defaultTaxRate ?? 0);
    const taxEnabled = storeSetting?.taxEnabled ?? true;
    const currency = storeSetting?.currency ?? 'INR';

    let subtotal = 0;
    let totalTax = 0;
    const rawLines: Array<{
      productId: string;
      variantId: string | null;
      productNameSnapshot: string;
      skuSnapshot: string;
      quantity: number;
      unitPrice: number;
      lineSub: number;
      taxRate: number;
    }> = [];

    for (const reqItem of dto.items) {
      const product = productMap.get(reqItem.productId);
      if (!product) {
        throw new BadRequestException({
          code: 'PRODUCT_NOT_FOUND',
          message: `Product ${reqItem.productId} does not belong to this store.`,
        });
      }

      const variant = reqItem.variantId
        ? product.variants.find((v) => v.id === reqItem.variantId)
        : undefined;
      if (reqItem.variantId && !variant) {
        throw new BadRequestException({
          code: 'VARIANT_NOT_FOUND',
          message: `Variant ${reqItem.variantId} not found for product ${product.name}.`,
        });
      }

      const catalogPrice = Number(
        variant?.discountPrice ?? variant?.sellingPrice ?? product.discountPrice ?? product.sellingPrice,
      );
      const unitPrice =
        reqItem.unitPriceOverride !== undefined && reqItem.unitPriceOverride >= 0
          ? Number(reqItem.unitPriceOverride.toFixed(2))
          : catalogPrice;
      const lineSub = Number((unitPrice * reqItem.quantity).toFixed(2));
      const rate = taxEnabled ? Number(product.taxRate ?? defaultTaxRate) : 0;

      subtotal = Number((subtotal + lineSub).toFixed(2));

      rawLines.push({
        productId: product.id,
        variantId: variant?.id ?? null,
        productNameSnapshot: variant
          ? `${product.name} (${[variant.size, variant.colour].filter(Boolean).join(' / ') || variant.sku})`
          : product.name,
        skuSnapshot: variant?.sku ?? product.sku,
        quantity: reqItem.quantity,
        unitPrice,
        lineSub,
        taxRate: rate,
      });
    }

    const discountAmount = Number(
      Math.min(subtotal, Math.max(0, dto.discountAmount ?? 0)).toFixed(2),
    );
    const discountRatio = subtotal > 0 ? discountAmount / subtotal : 0;

    const preparedItems = rawLines.map((line) => {
      const taxableLineSub = Math.max(0, line.lineSub * (1 - discountRatio));
      const lineTax = Number(((taxableLineSub * line.taxRate) / 100).toFixed(2));
      totalTax = Number((totalTax + lineTax).toFixed(2));
      return {
        productId: line.productId,
        variantId: line.variantId,
        productNameSnapshot: line.productNameSnapshot,
        skuSnapshot: line.skuSnapshot,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        taxAmount: lineTax,
        totalAmount: Number((taxableLineSub + lineTax).toFixed(2)),
      };
    });

    const totalAmount = Number(Math.max(0, subtotal - discountAmount + totalTax).toFixed(2));
    const orderNumber = `POS-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100000 + Math.random() * 900000)}`;
    const idempotencyKey =
      dto.idempotencyKey?.trim() || `pos_${tenantId}_${orderNumber}_${crypto.randomUUID()}`;

    const cleanName = dto.customerName?.trim() || 'Walk-in Customer';
    const cleanPhone = dto.customerPhone?.trim() || null;
    const customerEmail =
      dto.customerEmail?.trim().toLowerCase() ||
      (cleanPhone ? `walkin.${cleanPhone.replace(/[^0-9]/g, '')}@${tenant.slug}.local` : `walkin@${tenant.slug}.local`);

    const created = await this.prisma.$transaction(async (tx) => {
      let customer = await tx.customer.findUnique({
        where: { tenantId_email: { tenantId, email: customerEmail } },
      });

      if (!customer) {
        customer = await tx.customer.create({
          data: {
            tenantId,
            email: customerEmail,
            fullName: cleanName,
            phone: cleanPhone,
            passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
          },
        });
      }

      const order = await tx.order.create({
        data: {
          tenantId,
          customerId: customer.id,
          orderNumber,
          orderStatus: OrderStatus.DELIVERED,
          paymentStatus: PaymentStatus.PAID,
          subtotal,
          discountAmount,
          taxAmount: totalTax,
          shippingAmount: 0,
          totalAmount,
          currency,
          shippingAddressJson: {
            channel: 'IN_STORE_POS',
            paymentMethod: dto.paymentMethod,
            paymentReference: dto.paymentReference?.trim() || null,
            recipientName: cleanName,
            phone: cleanPhone || '',
            line1: 'In-Store Counter Sale',
            city: tenant.city,
            state: tenant.state,
          },
          notes: [
            `In-Store Counter Bill (${dto.paymentMethod})`,
            dto.paymentReference?.trim() ? `Ref: ${dto.paymentReference.trim()}` : null,
            dto.notes?.trim() || null,
          ]
            .filter(Boolean)
            .join(' · '),
        },
      });

      for (const item of preparedItems) {
        await tx.orderItem.create({
          data: {
            tenantId,
            orderId: order.id,
            ...item,
          },
        });
      }

      // Atomically reserve and immediately commit stock inside transaction (prevents overselling)
      await this.inventoryService.reserveStockInTransaction(
        tx,
        tenantId,
        order.id,
        preparedItems.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
      );
      await this.inventoryService.commitOrderReservationsInTransaction(tx, tenantId, order.id);

      await tx.orderStatusHistory.create({
        data: {
          tenantId,
          orderId: order.id,
          toStatus: OrderStatus.DELIVERED,
          note: `In-Store Counter Bill settled via ${dto.paymentMethod}`,
          changedById: actorId,
        },
      });

      const payment = await tx.storePayment.create({
        data: {
          tenantId,
          orderId: order.id,
          provider: PaymentProvider.MANUAL,
          providerOrderId: orderNumber,
          providerPaymentId: dto.paymentReference?.trim() || `POS-${dto.paymentMethod}-${Date.now()}`,
          amount: totalAmount,
          currency,
          status: PaymentStatus.PAID,
          idempotencyKey,
          rawResponseJson: {
            channel: 'IN_STORE_POS',
            paymentMethod: dto.paymentMethod,
            paymentReference: dto.paymentReference?.trim() || null,
          },
        },
      });

      return { order, customer, payment, items: preparedItems };
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'POS_BILL_CREATED',
      resourceType: 'Order',
      resourceId: created.order.id,
      afterJson: {
        orderNumber,
        paymentMethod: dto.paymentMethod,
        totalAmount,
        itemCount: preparedItems.length,
      },
    });

    this.realtime?.emitOrderAndStockChange(tenantId, {
      type: 'POS_SALE_CREATED',
      orderNumber,
      channel: 'IN_STORE_POS',
      productIds,
    });

    return {
      ...created,
      store: {
        storeName: storeSetting?.storeName || tenant.businessName,
        address: [tenant.addressLine1, tenant.city, tenant.state].filter(Boolean).join(', '),
        phone: storeSetting?.supportPhone || tenant.phone,
        email: storeSetting?.supportEmail || '',
      },
    };
  }

  async listTenantOrders(tenantId: string, query: ListOrdersQueryDto) {
    const where: Prisma.OrderWhereInput = {
      tenantId,
      ...(query.orderStatus ? { orderStatus: query.orderStatus } : {}),
      ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
      ...(query.channel === 'OFFLINE'
        ? { orderNumber: { startsWith: 'POS-' } }
        : query.channel === 'ONLINE'
          ? { NOT: { orderNumber: { startsWith: 'POS-' } } }
          : {}),
      ...(query.search
        ? {
            OR: [
              { orderNumber: { contains: query.search, mode: 'insensitive' } },
              { customer: { fullName: { contains: query.search, mode: 'insensitive' } } },
              { customer: { email: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          customer: { select: { id: true, fullName: true, email: true, phone: true } },
          items: {
            include: {
              product: {
                select: {
                  id: true,
                  sku: true,
                  images: {
                    include: { fileAsset: { select: { storageKey: true } } },
                    orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
                    take: 1,
                  },
                },
              },
              variant: { select: { id: true, size: true, colour: true, sku: true } },
            },
          },
          _count: { select: { items: true } },
        },
        orderBy: { createdAt: query.sortOrder },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async getOrderDetail(tenantId: string, orderId: string, customerId?: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        tenantId,
        ...(customerId ? { customerId } : {}),
      },
      include: {
        customer: { select: { id: true, fullName: true, email: true, phone: true } },
        items: {
          include: {
            product: {
              select: {
                id: true,
                sku: true,
                images: {
                  include: { fileAsset: { select: { storageKey: true } } },
                  orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
                  take: 1,
                },
              },
            },
            variant: { select: { id: true, size: true, colour: true, sku: true } },
          },
        },
        statusHistory: { orderBy: { createdAt: 'desc' } },
        payments: { orderBy: { createdAt: 'desc' } },
        refunds: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    return order;
  }

  async listCustomerOrders(tenantId: string, customerId: string) {
    return this.prisma.order.findMany({
      where: { tenantId, customerId },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                sku: true,
                images: {
                  include: { fileAsset: { select: { storageKey: true } } },
                  orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
                  take: 1,
                },
              },
            },
            variant: { select: { id: true, size: true, colour: true, sku: true } },
          },
        },
        payments: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async cancelCustomerOrder(
    tenantId: string,
    customerId: string,
    orderId: string,
    reason?: string,
  ) {
    const existing = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId, customerId },
      include: { items: true },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    const cancellable: OrderStatus[] = [
      OrderStatus.NEW,
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PROCESSING,
    ];
    if (!cancellable.includes(existing.orderStatus)) {
      throw new BadRequestException({
        code: 'ORDER_NOT_CANCELLABLE',
        message: `Orders in "${existing.orderStatus}" status can no longer be cancelled.`,
      });
    }

    const note = reason?.trim() || 'Cancelled by customer from storefront';

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.order.update({
        where: { id: existing.id },
        data: { orderStatus: OrderStatus.CANCELLED },
      });

      // 1. Release any active (uncommitted) reservations
      await this.inventoryService.releaseOrderReservationsInTransaction(
        tx,
        tenantId,
        existing.id,
        note,
      );

      // 2. Restock any already-committed reservations (e.g. COD orders)
      const committed = await tx.stockReservation.findMany({
        where: { tenantId, orderId: existing.id, status: ReservationStatus.COMMITTED },
      });
      for (const res of committed) {
        await tx.inventoryBalance.update({
          where: { id: res.inventoryBalanceId },
          data: {
            onHandQty: { increment: res.quantity },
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
            type: StockMovementType.RETURN_RESTOCK,
            quantityDelta: res.quantity,
            referenceType: 'Order',
            referenceId: existing.id,
            note: `Restocked from customer cancellation (${existing.orderNumber})`,
          },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          tenantId,
          orderId: existing.id,
          fromStatus: existing.orderStatus,
          toStatus: OrderStatus.CANCELLED,
          note,
          changedById: customerId,
        },
      });

      return next;
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.CUSTOMER,
      actorId: customerId,
      action: 'CUSTOMER_ORDER_CANCELLED',
      resourceType: 'Order',
      resourceId: existing.id,
      beforeJson: { orderStatus: existing.orderStatus },
      afterJson: { orderStatus: OrderStatus.CANCELLED, reason: note },
    });

    this.realtime?.emitOrderAndStockChange(tenantId, {
      type: 'ORDER_STATUS_UPDATED',
      orderNumber: existing.orderNumber,
      productIds: Array.from(new Set(existing.items.map((i) => i.productId))),
    });

    return updated;
  }

  async updateOrderStatus(
    tenantId: string,
    orderId: string,
    actorId: string,
    dto: UpdateOrderStatusDto,
  ) {
    const existing = await this.prisma.order.findFirst({ where: { id: orderId, tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.order.update({
        where: { id: existing.id },
        data: { orderStatus: dto.status },
      });

      if (dto.status === OrderStatus.CANCELLED) {
        await this.inventoryService.releaseOrderReservationsInTransaction(
          tx,
          tenantId,
          existing.id,
          dto.note || 'Order cancelled by store admin',
        );
      }

      await tx.orderStatusHistory.create({
        data: {
          tenantId,
          orderId: existing.id,
          fromStatus: existing.orderStatus,
          toStatus: dto.status,
          note: dto.note?.trim(),
          changedById: actorId,
        },
      });

      return next;
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'ORDER_STATUS_UPDATED',
      resourceType: 'Order',
      resourceId: existing.id,
      beforeJson: { orderStatus: existing.orderStatus },
      afterJson: { orderStatus: dto.status },
    });

    this.realtime?.emitOrderAndStockChange(tenantId, {
      type: 'ORDER_STATUS_UPDATED',
      orderNumber: existing.orderNumber,
    });

    return updated;
  }

  async verifyStorePayment(tenantId: string, dto: VerifyStorePaymentDto) {
    const payment = await this.prisma.storePayment.findFirst({
      where: { id: dto.storePaymentId, tenantId },
      include: { order: true },
    });
    if (!payment) {
      throw new NotFoundException({ code: 'STORE_PAYMENT_NOT_FOUND', message: 'Payment record not found.' });
    }
    if (payment.status === PaymentStatus.PAID) {
      return { alreadyPaid: true, payment };
    }
    if (payment.providerOrderId !== dto.providerOrderId) {
      throw new BadRequestException({ code: 'ORDER_MISMATCH', message: 'Provider order ID mismatch.' });
    }

    const gw = await this.paymentProviders.getDecryptedGatewayConfig(tenantId, payment.provider);
    if (!gw.secretKey) {
      throw new BadRequestException({
        code: 'GATEWAY_SECRET_MISSING',
        message: 'Store payment gateway secret is not configured.',
      });
    }

    const expectedSig = crypto
      .createHmac('sha256', gw.secretKey)
      .update(`${dto.providerOrderId}|${dto.providerPaymentId}`)
      .digest('hex');

    if (!this.safeEqual(expectedSig, dto.signature)) {
      throw new UnauthorizedException({
        code: 'STORE_PAYMENT_SIGNATURE_INVALID',
        message: 'Customer payment signature verification failed.',
      });
    }

    return this.confirmStorePayment(tenantId, payment.id, dto.providerPaymentId);
  }

  /**
   * Verified, idempotent webhook handler strictly for Tenant Customer Payments.
   */
  async handleTenantPaymentWebhook(
    tenantSlug: string,
    providerRaw: string,
    rawBody: Buffer,
    payload: Record<string, unknown>,
    headers: Record<string, string | string[] | undefined>,
  ) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug: tenantSlug.trim().toLowerCase() },
      select: { id: true, slug: true },
    });
    if (!tenant) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Store tenant not found.' });
    }

    const provider = providerRaw.trim().toUpperCase() as PaymentProvider;
    const gw = await this.paymentProviders.getDecryptedGatewayConfig(tenant.id, provider);
    const sigHeader = headers['x-razorpay-signature'] || headers['x-webhook-signature'];
    const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;

    if (!gw.webhookSecret || !signature) {
      throw new UnauthorizedException({
        code: 'WEBHOOK_SIGNATURE_MISSING',
        message: 'Tenant webhook secret or signature header is missing.',
      });
    }

    const expected = crypto.createHmac('sha256', gw.webhookSecret).update(rawBody).digest('hex');
    if (!this.safeEqual(expected, signature)) {
      throw new UnauthorizedException({
        code: 'WEBHOOK_SIGNATURE_INVALID',
        message: 'Tenant payment webhook signature verification failed.',
      });
    }

    const eventType = String(payload.event || payload.type || 'unknown');
    const paymentEntity = (
      payload.payload as { payment?: { entity?: Record<string, unknown> } } | undefined
    )?.payment?.entity;
    const providerOrderId = paymentEntity?.order_id
      ? String(paymentEntity.order_id)
      : payload.order_id
        ? String(payload.order_id)
        : undefined;
    const providerPaymentId = paymentEntity?.id
      ? String(paymentEntity.id)
      : payload.payment_id
        ? String(payload.payment_id)
        : undefined;
    const externalEventId = String(payload.id || `${tenant.slug}:${eventType}:${providerOrderId}`);

    const duplicate = await this.prisma.webhookEvent.findUnique({
      where: { provider_externalEventId: { provider, externalEventId } },
    });
    if (duplicate) {
      return { received: true, duplicate: true, eventId: duplicate.id };
    }

    const eventRow = await this.prisma.webhookEvent.create({
      data: {
        tenantId: tenant.id,
        scope: WebhookScope.TENANT_PAYMENT,
        provider,
        externalEventId,
        eventType,
        payloadJson: payload as Prisma.InputJsonValue,
        signatureVerified: true,
        status: WebhookStatus.RECEIVED,
      },
    });

    if (providerOrderId) {
      const storePayment = await this.prisma.storePayment.findFirst({
        where: { tenantId: tenant.id, provider, providerOrderId },
      });
      if (storePayment) {
        if (eventType === 'payment.captured' || eventType === 'order.paid') {
          if (storePayment.status !== PaymentStatus.PAID) {
            await this.confirmStorePayment(
              tenant.id,
              storePayment.id,
              providerPaymentId || `wh_${eventRow.id}`,
            );
          }
        } else if (eventType === 'payment.failed') {
          await this.failStorePayment(tenant.id, storePayment.id, 'Payment failed via gateway webhook');
        }
      }
    }

    await this.prisma.webhookEvent.update({
      where: { id: eventRow.id },
      data: { status: WebhookStatus.PROCESSED, processedAt: new Date() },
    });

    return { received: true, duplicate: false, eventId: eventRow.id };
  }

  async createRefund(tenantId: string, actorId: string, dto: CreateRefundDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, tenantId },
      include: {
        payments: { where: { status: PaymentStatus.PAID }, orderBy: { createdAt: 'desc' }, take: 1 },
        refunds: true,
      },
    });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    const paidPayment = order.payments[0];
    if (!paidPayment) {
      throw new BadRequestException({
        code: 'ORDER_NOT_PAID',
        message: 'Cannot refund an order that has no settled payment.',
      });
    }

    const alreadyRefunded = order.refunds
      .filter((r) => r.status !== RefundStatus.FAILED)
      .reduce((sum, r) => sum + Number(r.amount), 0);
    if (alreadyRefunded + dto.amount > Number(paidPayment.amount)) {
      throw new BadRequestException({
        code: 'REFUND_EXCEEDS_PAYMENT',
        message: 'Requested refund exceeds remaining refundable amount.',
      });
    }

    const isFullRefund = alreadyRefunded + dto.amount >= Number(paidPayment.amount);

    const refund = await this.prisma.$transaction(async (tx) => {
      const created = await tx.refund.create({
        data: {
          tenantId,
          orderId: order.id,
          storePaymentId: paidPayment.id,
          amount: dto.amount,
          currency: order.currency,
          reason: dto.reason.trim(),
          status: RefundStatus.PROCESSED,
          initiatedById: actorId,
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: isFullRefund ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED,
          ...(isFullRefund ? { orderStatus: OrderStatus.REFUNDED } : {}),
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          tenantId,
          orderId: order.id,
          fromStatus: order.orderStatus,
          toStatus: isFullRefund ? OrderStatus.REFUNDED : order.orderStatus,
          note: `Refund ${dto.amount} ${order.currency}: ${dto.reason.trim()}`,
          changedById: actorId,
        },
      });

      return created;
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'ORDER_REFUND_CREATED',
      resourceType: 'Refund',
      resourceId: refund.id,
      afterJson: { orderId: order.id, amount: dto.amount, reason: dto.reason },
    });

    return refund;
  }

  listRefunds(tenantId: string) {
    return this.prisma.refund.findMany({
      where: { tenantId },
      include: { order: { select: { orderNumber: true, totalAmount: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async confirmStorePayment(
    tenantId: string,
    storePaymentId: string,
    providerPaymentId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.storePayment.update({
        where: { id: storePaymentId },
        data: { status: PaymentStatus.PAID, providerPaymentId, failureReason: null },
      });

      const order = await tx.order.update({
        where: { id: payment.orderId },
        data: { paymentStatus: PaymentStatus.PAID, orderStatus: OrderStatus.CONFIRMED },
      });

      await this.inventoryService.commitOrderReservationsInTransaction(tx, tenantId, order.id);

      await tx.orderStatusHistory.create({
        data: {
          tenantId,
          orderId: order.id,
          fromStatus: OrderStatus.PENDING,
          toStatus: OrderStatus.CONFIRMED,
          note: `Payment verified (${providerPaymentId})`,
        },
      });

      return { alreadyPaid: false, payment, order };
    });
  }

  private async failStorePayment(tenantId: string, storePaymentId: string, reason: string) {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.storePayment.update({
        where: { id: storePaymentId },
        data: { status: PaymentStatus.FAILED, failureReason: reason },
      });
      await tx.order.update({
        where: { id: payment.orderId },
        data: { paymentStatus: PaymentStatus.FAILED, orderStatus: OrderStatus.CANCELLED },
      });
      await this.inventoryService.releaseOrderReservationsInTransaction(
        tx,
        tenantId,
        payment.orderId,
        reason,
      );
    });
  }

  private safeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }
}
