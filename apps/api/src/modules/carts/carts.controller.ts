import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { CartsService } from './carts.service';
import { AddCartItemDto, ApplyCartCouponDto, UpdateCartItemDto } from './dto/carts.dto';

@ApiTags('Carts')
@ApiBearerAuth()
@Controller('carts')
@TenantScoped()
@RequirePermissions('customer:self')
export class CartsController {
  constructor(private readonly cartsService: CartsService) {}

  @Get('current')
  @ApiOperation({ summary: 'Get authenticated customer shopping cart with server-side totals' })
  getCurrent(@CurrentTenant() tenant: TenantContext, @CurrentActor() actor: AuthenticatedActor) {
    return this.cartsService.getOrCreateCart(tenant.tenantId, actor.id);
  }

  @Post('items')
  @ApiOperation({ summary: 'Add item to shopping cart' })
  addItem(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: AddCartItemDto,
  ) {
    return this.cartsService.addItem(tenant.tenantId, actor.id, dto);
  }

  @Patch('items/:itemId')
  @ApiOperation({ summary: 'Update shopping cart item quantity' })
  updateItem(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return this.cartsService.updateItem(tenant.tenantId, actor.id, itemId, dto);
  }

  @Delete('items/:itemId')
  @ApiOperation({ summary: 'Remove item from shopping cart' })
  removeItem(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('itemId') itemId: string,
  ) {
    return this.cartsService.removeItem(tenant.tenantId, actor.id, itemId);
  }

  @Post('coupon')
  @ApiOperation({ summary: 'Apply validated coupon code to cart' })
  applyCoupon(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: ApplyCartCouponDto,
  ) {
    return this.cartsService.applyCoupon(tenant.tenantId, actor.id, dto.code);
  }

  @Delete('coupon')
  @ApiOperation({ summary: 'Remove coupon code from cart' })
  removeCoupon(@CurrentTenant() tenant: TenantContext, @CurrentActor() actor: AuthenticatedActor) {
    return this.cartsService.removeCoupon(tenant.tenantId, actor.id);
  }
}
