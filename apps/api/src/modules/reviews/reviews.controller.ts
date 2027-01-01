import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReviewStatus } from '@prisma/client';
import {
  CurrentActor,
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { PrismaService } from '../../database/prisma.service';
import { CreateReviewDto, ModerateReviewDto } from './dto/reviews.dto';

@ApiTags('Reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get('product/:productId')
  @ApiOperation({ summary: 'List approved reviews for a storefront product' })
  listProductReviews(
    @CurrentTenant() tenant: TenantContext | undefined,
    @Param('productId') productId: string,
  ) {
    if (!tenant) {
      throw new BadRequestException({ code: 'STORE_DOMAIN_REQUIRED', message: 'Verified X-Store-Domain header required.' });
    }
    return this.prisma.review.findMany({
      where: { tenantId: tenant.tenantId, productId, status: ReviewStatus.APPROVED },
      include: { customer: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  @ApiBearerAuth()
  @Post()
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'Submit product review as authenticated customer' })
  async create(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CreateReviewDto,
  ) {
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, tenantId: tenant.tenantId, deletedAt: null },
    });
    if (!product) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found in this store.' });
    }

    return this.prisma.review.upsert({
      where: {
        tenantId_productId_customerId: {
          tenantId: tenant.tenantId,
          productId: dto.productId,
          customerId: actor.id,
        },
      },
      create: {
        tenantId: tenant.tenantId,
        productId: dto.productId,
        customerId: actor.id,
        rating: dto.rating,
        title: dto.title?.trim(),
        comment: dto.comment?.trim(),
        status: ReviewStatus.PENDING,
      },
      update: {
        rating: dto.rating,
        title: dto.title?.trim(),
        comment: dto.comment?.trim(),
        status: ReviewStatus.PENDING,
      },
    });
  }

  @ApiBearerAuth()
  @Get()
  @TenantScoped()
  @RequirePermissions('tenant:reviews:moderate')
  @ApiOperation({ summary: 'List all product reviews for moderation (Tenant Admin)' })
  listForModeration(@CurrentTenant() tenant: TenantContext) {
    return this.prisma.review.findMany({
      where: { tenantId: tenant.tenantId },
      include: {
        product: { select: { name: true, sku: true } },
        customer: { select: { fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @ApiBearerAuth()
  @Patch(':id/moderate')
  @TenantScoped()
  @RequirePermissions('tenant:reviews:moderate')
  @ApiOperation({ summary: 'Approve or reject customer review (Tenant Admin)' })
  async moderate(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: ModerateReviewDto,
  ) {
    const existing = await this.prisma.review.findFirst({ where: { id, tenantId: tenant.tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'REVIEW_NOT_FOUND', message: 'Review not found.' });
    }
    return this.prisma.review.update({ where: { id: existing.id }, data: { status: dto.status } });
  }
}
