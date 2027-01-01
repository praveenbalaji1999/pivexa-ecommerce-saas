import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { RequireQuota } from '../../common/decorators/entitlement.decorators';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { CatalogService } from './catalog.service';
import {
  AttachProductImageDto,
  CreateProductDto,
  CreateProductVariantDto,
  ListProductsQueryDto,
  UpdateProductDto,
} from './dto/catalog.dto';

@ApiTags('Products & Catalog')
@Controller('products')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Public()
  @Get('storefront')
  @ApiOperation({ summary: 'Browse/search active storefront products (resolved via X-Store-Domain)' })
  listStorefront(@CurrentTenant() tenant: TenantContext | undefined, @Query() query: ListProductsQueryDto) {
    if (!tenant) {
      throw new BadRequestException({
        code: 'STORE_DOMAIN_REQUIRED',
        message: 'A verified X-Store-Domain header is required.',
      });
    }
    return this.catalogService.listProducts(tenant.tenantId, query, true);
  }

  @Public()
  @Get('storefront/:slug')
  @ApiOperation({ summary: 'Get active product details by slug for storefront' })
  getStorefrontBySlug(@CurrentTenant() tenant: TenantContext | undefined, @Param('slug') slug: string) {
    if (!tenant) {
      throw new BadRequestException({
        code: 'STORE_DOMAIN_REQUIRED',
        message: 'A verified X-Store-Domain header is required.',
      });
    }
    return this.catalogService.getStorefrontProductBySlug(tenant.tenantId, slug);
  }

  @ApiBearerAuth()
  @Get()
  @TenantScoped()
  @RequirePermissions('tenant:products:read')
  @ApiOperation({ summary: 'List products for current tenant' })
  list(@CurrentTenant() tenant: TenantContext, @Query() query: ListProductsQueryDto) {
    return this.catalogService.listProducts(tenant.tenantId, query, false);
  }

  @ApiBearerAuth()
  @Get(':id')
  @TenantScoped()
  @RequirePermissions('tenant:products:read')
  @ApiOperation({ summary: 'Get product detail with variants, images, and stock balances' })
  getById(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.catalogService.getProductById(tenant.tenantId, id);
  }

  @ApiBearerAuth()
  @Post()
  @TenantScoped()
  @RequirePermissions('tenant:products:write')
  @RequireQuota('products')
  @ApiOperation({ summary: 'Create product with opening stock (plan product limit enforced)' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CreateProductDto,
  ) {
    return this.catalogService.createProduct(tenant.tenantId, actor.id, dto);
  }

  @ApiBearerAuth()
  @Patch(':id')
  @TenantScoped()
  @RequirePermissions('tenant:products:write')
  @ApiOperation({ summary: 'Update product in current tenant' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.catalogService.updateProduct(tenant.tenantId, id, dto);
  }

  @ApiBearerAuth()
  @Delete(':id')
  @TenantScoped()
  @RequirePermissions('tenant:products:write')
  @ApiOperation({ summary: 'Archive (soft-delete) product in current tenant' })
  archive(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.catalogService.archiveProduct(tenant.tenantId, id);
  }

  @ApiBearerAuth()
  @Post(':id/variants')
  @TenantScoped()
  @RequirePermissions('tenant:products:write')
  @ApiOperation({ summary: 'Add size/colour/material variant to a product' })
  addVariant(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: CreateProductVariantDto,
  ) {
    return this.catalogService.addVariant(tenant.tenantId, id, actor.id, dto);
  }

  @ApiBearerAuth()
  @Post(':id/images')
  @TenantScoped()
  @RequirePermissions('tenant:products:write')
  @ApiOperation({ summary: 'Attach a tenant-owned uploaded FileAsset to a product' })
  attachImage(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: AttachProductImageDto,
  ) {
    return this.catalogService.attachImage(tenant.tenantId, id, dto);
  }
}
