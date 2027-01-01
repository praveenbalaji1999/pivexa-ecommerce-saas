import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import {
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { CartsService } from '../carts/carts.service';
import { CouponsService } from '../coupons/coupons.service';
import { InventoryService } from '../inventory/inventory.service';
import { PaymentProvidersService } from '../payment-providers/payment-providers.service';
import { RealtimeEventsService } from '../realtime/realtime-events.service';
import { CheckoutDto } from './dto/checkout.dto';

@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cartsService: CartsService,
    private readonly couponsService: CouponsService,
    private readonly inventoryService: InventoryService,
    private readonly paymentProviders: PaymentProvidersService,
    @Optional() private readonly realtime?: RealtimeEventsService,
  ) {}

  /**
   * Transactional storefront checkout:
   * - Validates cart & tenant payment provider
   * - Computes authoritative subtotal, coupon discount, tax, and total on the server
   * - Atomically reserves stock with optimistic version lock (prevents overselling)
   * - Creates Order, OrderItems, OrderStatusHistory, and StorePayment
   * - Commits stock immediately for COD, or holds reservation pending server-verified payment
   */
  async checkout(tenantId: string, customerId: string, dto: CheckoutDto) {
    const cart = await this.cartsService.getOrCreateCart(tenantId, customerId);
    if (!cart.items || cart.items.length === 0) {
      throw new BadRequestException({ code: 'CART_EMPTY', message: 'Your shopping cart is empty.' });
    }

    // Resolve shipping address
    let shippingAddress: Record<string, string> | null = dto.shippingAddress ?? null;
    if (!shippingAddress && dto.addressId) {
      const addr = await this.prisma.customerAddress.findFirst({
        where: { id: dto.addressId, tenantId, customerId },
      });
      if (!addr) {
        throw new BadRequestException({
          code: 'ADDRESS_NOT_FOUND',
          message: 'Selected shipping address was not found.',
        });
      }
      shippingAddress = {
        recipientName: addr.recipientName,
        phone: addr.phone,
        line1: addr.line1,
        ...(addr.line2 ? { line2: addr.line2 } : {}),
        city: addr.city,
        state: addr.state,
        postalCode: addr.postalCode,
        country: addr.country,
      };
    }
    if (!shippingAddress) {
      throw new BadRequestException({
        code: 'SHIPPING_ADDRESS_REQUIRED',
        message: 'Provide either addressId or shippingAddress.',
      });
    }

    // Verify tenant has enabled the selected customer payment provider
    const gatewayConfig = await this.paymentProviders.getDecryptedGatewayConfig(
      tenantId,
      dto.paymentProvider,
    );

    const activeCouponCode = dto.couponCode || cart.couponCode;
    let couponId: string | null = null;
    let discountAmount = 0;
    if (activeCouponCode) {
      const evaluated = await this.couponsService.evaluateCoupon(
        tenantId,
        activeCouponCode,
        cart.subtotal,
      );
      couponId = evaluated.couponId;
      discountAmount = evaluated.discountAmount;
    }

    const shippingAmount = Number((dto.shippingAmount ?? 0).toFixed(2));
    const totalAmount = Number(
      Math.max(0, cart.subtotal - discountAmount + cart.taxAmount + shippingAmount).toFixed(2),
    );
    const orderNumber = `ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100000 + Math.random() * 900000)}`;
    const idempotencyKey =
      dto.idempotencyKey || `store_${tenantId}_${orderNumber}_${crypto.randomUUID()}`;

    const result = await this.prisma.$transaction(async (tx) => {
      const isCod = dto.paymentProvider === PaymentProvider.COD;

      const order = await tx.order.create({
        data: {
          tenantId,
          customerId,
          orderNumber,
          orderStatus: isCod ? OrderStatus.CONFIRMED : OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          subtotal: cart.subtotal,
          discountAmount,
          taxAmount: cart.taxAmount,
          shippingAmount,
          totalAmount,
          currency: cart.currency,
          couponCode: activeCouponCode ?? null,
          shippingAddressJson: shippingAddress as Prisma.InputJsonValue,
          notes: dto.notes?.trim(),
        },
      });

      await tx.orderItem.createMany({
        data: cart.items.map((item) => {
          const unit = Number(
            item.variant
              ? item.variant.discountPrice ?? item.variant.sellingPrice
              : item.product.discountPrice ?? item.product.sellingPrice,
          );
          const lineSub = unit * item.quantity;
          const lineTax = Number(((lineSub * Number(item.product.taxRate ?? 0)) / 100).toFixed(2));
          return {
            tenantId,
            orderId: order.id,
            productId: item.productId,
            variantId: item.variantId,
            productNameSnapshot: item.product.name,
            skuSnapshot: item.variant?.sku || item.product.sku,
            quantity: item.quantity,
            unitPrice: unit,
            taxAmount: lineTax,
            totalAmount: Number((lineSub + lineTax).toFixed(2)),
          };
        }),
      });

      // Reserve inventory atomically to prevent overselling
      await this.inventoryService.reserveStockInTransaction(
        tx,
        tenantId,
        order.id,
        cart.items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
      );

      // For COD, commit reservation immediately since order is confirmed
      if (isCod) {
        await this.inventoryService.commitOrderReservationsInTransaction(tx, tenantId, order.id);
      }

      await tx.orderStatusHistory.create({
        data: {
          tenantId,
          orderId: order.id,
          fromStatus: null,
          toStatus: order.orderStatus,
          note: isCod ? 'Order placed with Cash on Delivery' : 'Order placed awaiting gateway payment',
        },
      });

      const providerOrderId = isCod ? `cod_${orderNumber}` : `gw_${orderNumber}`;
      const storePayment = await tx.storePayment.create({
        data: {
          tenantId,
          orderId: order.id,
          provider: dto.paymentProvider,
          providerOrderId,
          amount: totalAmount,
          currency: cart.currency,
          status: PaymentStatus.PENDING,
          idempotencyKey,
        },
      });

      if (couponId) {
        await tx.coupon.update({
          where: { id: couponId },
          data: { usageCount: { increment: 1 } },
        });
      }

      // Clear cart
      await tx.cartItem.deleteMany({ where: { cartId: cart.id, tenantId } });
      await tx.cart.update({ where: { id: cart.id }, data: { couponCode: null } });

      return { order, storePayment };
    });

    // Notify tenant POS terminals & open storefront tabs immediately after DB commit
    this.realtime?.emitOrderAndStockChange(tenantId, {
      type: 'ORDER_CREATED',
      orderNumber: result.order.orderNumber,
      channel: 'ONLINE',
      productIds: Array.from(new Set(cart.items.map((i) => i.productId))),
    });

    return {
      order: result.order,
      payment: {
        id: result.storePayment.id,
        provider: result.storePayment.provider,
        providerOrderId: result.storePayment.providerOrderId,
        amount: result.storePayment.amount,
        currency: result.storePayment.currency,
        status: result.storePayment.status,
        publicKey: gatewayConfig.publicKey,
        isTestMode: gatewayConfig.isTestMode,
      },
    };
  }
}
