import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { RequireQuota } from '../../common/decorators/entitlement.decorators';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { CheckoutService } from './checkout.service';
import { CheckoutDto } from './dto/checkout.dto';

@ApiTags('Checkout')
@ApiBearerAuth()
@Controller('checkout')
@TenantScoped()
@RequirePermissions('customer:self')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @Post()
  @RequireQuota('orders')
  @ApiOperation({ summary: 'Place order with transactional stock reservation & tenant payment creation' })
  checkout(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CheckoutDto,
  ) {
    return this.checkoutService.checkout(tenant.tenantId, actor.id, dto);
  }
}
