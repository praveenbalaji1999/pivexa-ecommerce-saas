import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { TenantContext } from '../../common/types/request-context.type';
import { CouponsService } from './coupons.service';
import { CreateCouponDto, ValidateCouponDto } from './dto/coupons.dto';

@ApiTags('Coupons')
@ApiBearerAuth()
@Controller('coupons')
@TenantScoped()
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Get()
  @RequirePermissions('tenant:coupons:manage')
  @ApiOperation({ summary: 'List store coupons (Tenant Admin)' })
  list(@CurrentTenant() tenant: TenantContext) {
    return this.couponsService.list(tenant.tenantId);
  }

  @Post()
  @RequirePermissions('tenant:coupons:manage')
  @ApiOperation({ summary: 'Create store discount coupon (Tenant Admin)' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateCouponDto) {
    return this.couponsService.create(tenant.tenantId, dto);
  }

  @Patch(':id/toggle')
  @RequirePermissions('tenant:coupons:manage')
  @ApiOperation({ summary: 'Activate or deactivate a coupon' })
  toggle(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
  ) {
    return this.couponsService.toggleActive(tenant.tenantId, id, Boolean(body.isActive));
  }

  @Delete(':id')
  @RequirePermissions('tenant:coupons:manage')
  @ApiOperation({ summary: 'Delete coupon' })
  remove(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.couponsService.remove(tenant.tenantId, id);
  }

  @Post('validate')
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'Validate coupon code and compute server-side discount' })
  validate(@CurrentTenant() tenant: TenantContext, @Body() dto: ValidateCouponDto) {
    return this.couponsService.evaluateCoupon(tenant.tenantId, dto.code, dto.orderSubtotal);
  }
}
