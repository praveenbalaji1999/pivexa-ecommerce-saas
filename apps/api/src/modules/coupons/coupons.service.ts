import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CouponType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CreateCouponDto } from './dto/coupons.dto';

@Injectable()
export class CouponsService {
  constructor(private readonly prisma: PrismaService) {}

  list(tenantId: string) {
    return this.prisma.coupon.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(tenantId: string, dto: CreateCouponDto) {
    const code = dto.code.trim().toUpperCase();
    const dup = await this.prisma.coupon.findUnique({
      where: { tenantId_code: { tenantId, code } },
    });
    if (dup) {
      throw new ConflictException({
        code: 'COUPON_CODE_EXISTS',
        message: `Coupon code "${code}" already exists in this store.`,
      });
    }

    return this.prisma.coupon.create({
      data: {
        tenantId,
        code,
        description: dto.description?.trim(),
        type: dto.type,
        value: dto.value,
        minOrderAmount: dto.minOrderAmount ?? null,
        maxDiscountAmount: dto.maxDiscountAmount ?? null,
        usageLimit: dto.usageLimit ?? null,
        startsAt: new Date(dto.startsAt),
        endsAt: new Date(dto.endsAt),
        isActive: dto.isActive ?? true,
      },
    });
  }

  async toggleActive(tenantId: string, id: string, isActive: boolean) {
    const existing = await this.prisma.coupon.findFirst({ where: { id, tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'COUPON_NOT_FOUND', message: 'Coupon not found.' });
    }
    return this.prisma.coupon.update({ where: { id: existing.id }, data: { isActive } });
  }

  async remove(tenantId: string, id: string) {
    const existing = await this.prisma.coupon.findFirst({ where: { id, tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'COUPON_NOT_FOUND', message: 'Coupon not found.' });
    }
    await this.prisma.coupon.delete({ where: { id: existing.id } });
    return { deleted: true };
  }

  async evaluateCoupon(tenantId: string, rawCode: string, subtotal: number) {
    const code = rawCode.trim().toUpperCase();
    const coupon = await this.prisma.coupon.findUnique({
      where: { tenantId_code: { tenantId, code } },
    });
    const now = new Date();
    if (!coupon || !coupon.isActive || coupon.startsAt > now || coupon.endsAt < now) {
      throw new BadRequestException({
        code: 'COUPON_INVALID_OR_EXPIRED',
        message: 'Coupon code is invalid or expired.',
      });
    }
    if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) {
      throw new BadRequestException({
        code: 'COUPON_USAGE_LIMIT_REACHED',
        message: 'Coupon usage limit has been reached.',
      });
    }
    if (coupon.minOrderAmount !== null && subtotal < Number(coupon.minOrderAmount)) {
      throw new BadRequestException({
        code: 'COUPON_MIN_ORDER_NOT_MET',
        message: `Minimum order subtotal of ${coupon.minOrderAmount} required for this coupon.`,
      });
    }

    let discount =
      coupon.type === CouponType.PERCENTAGE
        ? (subtotal * Number(coupon.value)) / 100
        : Number(coupon.value);
    if (coupon.maxDiscountAmount !== null) {
      discount = Math.min(discount, Number(coupon.maxDiscountAmount));
    }
    discount = Math.min(discount, subtotal);
    discount = Number(discount.toFixed(2));

    return {
      couponId: coupon.id,
      code: coupon.code,
      discountAmount: discount,
    };
  }
}
