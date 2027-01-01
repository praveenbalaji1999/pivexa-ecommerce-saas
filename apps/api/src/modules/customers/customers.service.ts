import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { CustomerStatus, Prisma } from '@prisma/client';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { buildPaginatedResult, PaginationQueryDto } from '../../common/dto/pagination.dto';
import {
  generateSecureToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from '../../common/utils/crypto.util';
import {
  CustomerLoginDto,
  CustomerRegisterDto,
  ToggleWishlistDto,
  UpdateCustomerProfileDto,
  UpdateCustomerStatusDto,
  UpsertCustomerAddressDto,
} from './dto/customers.dto';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async registerCustomer(tenantId: string, dto: CustomerRegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.customer.findUnique({
      where: { tenantId_email: { tenantId, email } },
    });
    if (existing) {
      throw new ConflictException({
        code: 'CUSTOMER_EMAIL_EXISTS',
        message: 'An account with this email already exists in this store.',
      });
    }

    const customer = await this.prisma.customer.create({
      data: {
        tenantId,
        email,
        fullName: dto.fullName.trim(),
        phone: dto.phone?.trim(),
        passwordHash: hashPassword(dto.password),
      },
      select: { id: true, tenantId: true, email: true, fullName: true, phone: true, status: true },
    });

    const tokens = await this.issueCustomerTokens(tenantId, customer.id, customer.email);
    return { customer, tokens };
  }

  async loginCustomer(tenantId: string, dto: CustomerLoginDto) {
    const email = dto.email.trim().toLowerCase();
    const customer = await this.prisma.customer.findUnique({
      where: { tenantId_email: { tenantId, email } },
    });
    if (!customer || !verifyPassword(dto.password, customer.passwordHash)) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }
    if (customer.status !== CustomerStatus.ACTIVE) {
      throw new ForbiddenException({
        code: 'CUSTOMER_BLOCKED',
        message: 'Your customer account has been blocked by the store.',
      });
    }

    await this.prisma.customer.update({
      where: { id: customer.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await this.issueCustomerTokens(tenantId, customer.id, customer.email);
    return {
      customer: {
        id: customer.id,
        tenantId: customer.tenantId,
        email: customer.email,
        fullName: customer.fullName,
        phone: customer.phone,
      },
      tokens,
    };
  }

  async getMyProfile(tenantId: string, customerId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, tenantId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        status: true,
        createdAt: true,
        addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] },
      },
    });
    if (!customer) {
      throw new NotFoundException({ code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found.' });
    }
    return customer;
  }

  async updateMyProfile(tenantId: string, customerId: string, dto: UpdateCustomerProfileDto) {
    const existing = await this.prisma.customer.findFirst({ where: { id: customerId, tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found.' });
    }
    return this.prisma.customer.update({
      where: { id: existing.id },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
      },
      select: { id: true, email: true, fullName: true, phone: true },
    });
  }

  async addAddress(tenantId: string, customerId: string, dto: UpsertCustomerAddressDto) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.customerAddress.updateMany({
          where: { tenantId, customerId, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.customerAddress.create({
        data: {
          tenantId,
          customerId,
          label: dto.label?.trim() || 'Home',
          recipientName: dto.recipientName.trim(),
          phone: dto.phone.trim(),
          line1: dto.line1.trim(),
          line2: dto.line2?.trim(),
          city: dto.city.trim(),
          state: dto.state.trim(),
          postalCode: dto.postalCode.trim(),
          country: dto.country.trim(),
          isDefault: dto.isDefault ?? false,
        },
      });
    });
  }

  async deleteAddress(tenantId: string, customerId: string, addressId: string) {
    const existing = await this.prisma.customerAddress.findFirst({
      where: { id: addressId, tenantId, customerId },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'ADDRESS_NOT_FOUND', message: 'Address not found.' });
    }
    await this.prisma.customerAddress.delete({ where: { id: existing.id } });
    return { deleted: true };
  }

  async listWishlist(tenantId: string, customerId: string) {
    return this.prisma.wishlistItem.findMany({
      where: { tenantId, customerId },
      include: {
        product: { select: { id: true, name: true, slug: true, sellingPrice: true, discountPrice: true } },
        variant: { select: { id: true, sku: true, size: true, colour: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addWishlistItem(tenantId: string, customerId: string, dto: ToggleWishlistDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, tenantId, deletedAt: null },
    });
    if (!product) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found in this store.' });
    }

    const existing = await this.prisma.wishlistItem.findFirst({
      where: { tenantId, customerId, productId: dto.productId, variantId: dto.variantId ?? null },
    });
    if (existing) {
      return existing;
    }

    return this.prisma.wishlistItem.create({
      data: {
        tenantId,
        customerId,
        productId: dto.productId,
        variantId: dto.variantId ?? null,
      },
    });
  }

  async removeWishlistItem(tenantId: string, customerId: string, itemId: string) {
    const existing = await this.prisma.wishlistItem.findFirst({
      where: { id: itemId, tenantId, customerId },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'WISHLIST_ITEM_NOT_FOUND', message: 'Wishlist item not found.' });
    }
    await this.prisma.wishlistItem.delete({ where: { id: existing.id } });
    return { deleted: true };
  }

  // Tenant Admin customer management
  async listTenantCustomers(tenantId: string, query: PaginationQueryDto) {
    const where: Prisma.CustomerWhereInput = {
      tenantId,
      deletedAt: null,
      ...(query.search
        ? {
            OR: [
              { fullName: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          _count: { select: { orders: true } },
        },
        orderBy: { createdAt: query.sortOrder },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.customer.count({ where }),
    ]);

    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async getTenantCustomerDetail(tenantId: string, customerId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, tenantId, deletedAt: null },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        status: true,
        createdAt: true,
        addresses: true,
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 25,
          select: {
            id: true,
            orderNumber: true,
            orderStatus: true,
            paymentStatus: true,
            totalAmount: true,
            currency: true,
            createdAt: true,
          },
        },
      },
    });
    if (!customer) {
      throw new NotFoundException({ code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found in this tenant.' });
    }

    const totalSpendAgg = await this.prisma.order.aggregate({
      where: { tenantId, customerId, paymentStatus: 'PAID' },
      _sum: { totalAmount: true },
    });

    return {
      ...customer,
      totalSpent: Number(totalSpendAgg._sum.totalAmount ?? 0),
    };
  }

  async updateTenantCustomerStatus(tenantId: string, customerId: string, dto: UpdateCustomerStatusDto) {
    const existing = await this.prisma.customer.findFirst({
      where: { id: customerId, tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found in this tenant.' });
    }

    return this.prisma.customer.update({
      where: { id: existing.id },
      data: { status: dto.status },
      select: { id: true, email: true, fullName: true, status: true },
    });
  }

  private async issueCustomerTokens(tenantId: string, customerId: string, email: string) {
    const rawRefresh = generateSecureToken(48);
    const session = await this.prisma.userSession.create({
      data: {
        customerId,
        tenantId,
        refreshTokenHash: sha256Hex(rawRefresh),
        familyId: crypto.randomUUID(),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const accessToken = await this.jwtService.signAsync(
      {
        sub: customerId,
        actorType: 'CUSTOMER',
        email,
        sid: session.id,
        tid: tenantId,
      },
      {
        secret: this.configService.get<string>('jwt.accessSecret'),
        expiresIn: this.configService.get<string>('jwt.accessExpiresIn', '15m') as unknown as number,
      },
    );

    return {
      accessToken,
      refreshToken: rawRefresh,
      tokenType: 'Bearer' as const,
      expiresIn: this.configService.get<string>('jwt.accessExpiresIn', '15m'),
    };
  }
}
