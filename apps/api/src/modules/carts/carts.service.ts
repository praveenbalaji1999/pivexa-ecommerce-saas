import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ProductStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CouponsService } from '../coupons/coupons.service';
import { AddCartItemDto, UpdateCartItemDto } from './dto/carts.dto';

@Injectable()
export class CartsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly couponsService: CouponsService,
  ) {}

  async getOrCreateCart(tenantId: string, customerId: string) {
    let cart = await this.prisma.cart.findFirst({
      where: { tenantId, customerId },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                sku: true,
                sellingPrice: true,
                discountPrice: true,
                taxRate: true,
                images: {
                  include: { fileAsset: { select: { storageKey: true } } },
                  orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
                  take: 1,
                },
              },
            },
            variant: {
              select: { id: true, sku: true, size: true, colour: true, sellingPrice: true, discountPrice: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!cart) {
      const settings = await this.prisma.storeSetting.findUnique({ where: { tenantId } });
      cart = await this.prisma.cart.create({
        data: {
          tenantId,
          customerId,
          currency: settings?.currency || 'INR',
        },
        include: {
          items: {
            include: {
              product: {
                select: { id: true, name: true, slug: true, sku: true, sellingPrice: true, discountPrice: true, taxRate: true },
              },
              variant: {
                select: { id: true, sku: true, size: true, colour: true, sellingPrice: true, discountPrice: true },
              },
            },
          },
        },
      });
    }

    return this.decorateCartSummary(tenantId, cart);
  }

  async addItem(tenantId: string, customerId: string, dto: AddCartItemDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, tenantId, status: ProductStatus.ACTIVE, deletedAt: null },
    });
    if (!product) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not available in this store.' });
    }

    let unitPrice = Number(product.discountPrice ?? product.sellingPrice);
    if (dto.variantId) {
      const variant = await this.prisma.productVariant.findFirst({
        where: { id: dto.variantId, tenantId, productId: product.id, isActive: true },
      });
      if (!variant) {
        throw new NotFoundException({ code: 'VARIANT_NOT_FOUND', message: 'Product variant not found.' });
      }
      unitPrice = Number(variant.discountPrice ?? variant.sellingPrice);
    }

    const cartSummary = await this.getOrCreateCart(tenantId, customerId);
    const existingItem = await this.prisma.cartItem.findFirst({
      where: {
        tenantId,
        cartId: cartSummary.id,
        productId: dto.productId,
        variantId: dto.variantId ?? null,
      },
    });

    const desiredQty = (existingItem?.quantity ?? 0) + dto.quantity;
    await this.assertStockAvailable(tenantId, dto.productId, dto.variantId ?? null, desiredQty);

    if (existingItem) {
      await this.prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: existingItem.quantity + dto.quantity, unitPriceSnapshot: unitPrice },
      });
    } else {
      await this.prisma.cartItem.create({
        data: {
          tenantId,
          cartId: cartSummary.id,
          productId: dto.productId,
          variantId: dto.variantId ?? null,
          quantity: dto.quantity,
          unitPriceSnapshot: unitPrice,
        },
      });
    }

    return this.getOrCreateCart(tenantId, customerId);
  }

  async updateItem(tenantId: string, customerId: string, itemId: string, dto: UpdateCartItemDto) {
    const cart = await this.getOrCreateCart(tenantId, customerId);
    const existing = await this.prisma.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id, tenantId },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'CART_ITEM_NOT_FOUND', message: 'Cart item not found.' });
    }

    await this.assertStockAvailable(tenantId, existing.productId, existing.variantId, dto.quantity);

    await this.prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: dto.quantity },
    });
    return this.getOrCreateCart(tenantId, customerId);
  }

  async removeItem(tenantId: string, customerId: string, itemId: string) {
    const cart = await this.getOrCreateCart(tenantId, customerId);
    const existing = await this.prisma.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id, tenantId },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'CART_ITEM_NOT_FOUND', message: 'Cart item not found.' });
    }
    await this.prisma.cartItem.delete({ where: { id: existing.id } });
    return this.getOrCreateCart(tenantId, customerId);
  }

  async applyCoupon(tenantId: string, customerId: string, code: string) {
    const cart = await this.getOrCreateCart(tenantId, customerId);
    const evaluated = await this.couponsService.evaluateCoupon(tenantId, code, cart.subtotal);
    await this.prisma.cart.update({
      where: { id: cart.id },
      data: { couponCode: evaluated.code },
    });
    return this.getOrCreateCart(tenantId, customerId);
  }

  async removeCoupon(tenantId: string, customerId: string) {
    const cart = await this.getOrCreateCart(tenantId, customerId);
    await this.prisma.cart.update({
      where: { id: cart.id },
      data: { couponCode: null },
    });
    return this.getOrCreateCart(tenantId, customerId);
  }

  private async assertStockAvailable(
    tenantId: string,
    productId: string,
    variantId: string | null,
    desiredQty: number,
  ): Promise<void> {
    const balance = await this.prisma.inventoryBalance.findFirst({
      where: { tenantId, productId, variantId },
    });
    const available = balance ? Math.max(0, balance.onHandQty - balance.reservedQty) : 0;
    if (available <= 0) {
      throw new BadRequestException({
        code: 'OUT_OF_STOCK',
        message: 'This product is currently out of stock.',
      });
    }
    if (desiredQty > available) {
      throw new BadRequestException({
        code: 'INSUFFICIENT_STOCK',
        message: `Only ${available} unit(s) available in stock.`,
      });
    }
  }

  private async decorateCartSummary(
    tenantId: string,
    cart: {
      id: string;
      currency: string;
      couponCode: string | null;
      items: Array<{
        id: string;
        productId: string;
        variantId: string | null;
        quantity: number;
        unitPriceSnapshot: unknown;
        product: { name: string; slug: string; sku: string; sellingPrice: unknown; discountPrice: unknown; taxRate: unknown };
        variant: { sku: string; size: string | null; colour: string | null; sellingPrice: unknown; discountPrice: unknown } | null;
      }>;
    },
  ) {
    let subtotal = 0;
    let taxAmount = 0;
    for (const item of cart.items) {
      const unit = Number(
        item.variant
          ? item.variant.discountPrice ?? item.variant.sellingPrice
          : item.product.discountPrice ?? item.product.sellingPrice,
      );
      const lineTotal = unit * item.quantity;
      subtotal += lineTotal;
      taxAmount += (lineTotal * Number(item.product.taxRate ?? 0)) / 100;
    }
    subtotal = Number(subtotal.toFixed(2));
    taxAmount = Number(taxAmount.toFixed(2));

    let discountAmount = 0;
    if (cart.couponCode && subtotal > 0) {
      try {
        const res = await this.couponsService.evaluateCoupon(tenantId, cart.couponCode, subtotal);
        discountAmount = res.discountAmount;
      } catch {
        discountAmount = 0;
      }
    }

    const totalAmount = Number(Math.max(0, subtotal - discountAmount + taxAmount).toFixed(2));

    return {
      ...cart,
      subtotal,
      discountAmount,
      taxAmount,
      totalAmount,
    };
  }
}
