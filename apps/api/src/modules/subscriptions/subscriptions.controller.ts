import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  PlatformOnly,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import {
  AssignSubscriptionDto,
  CancelSubscriptionDto,
  ChangePlanDto,
  ListSubscriptionsQueryDto,
} from './dto/subscriptions.dto';
import { SubscriptionsService } from './subscriptions.service';

@ApiTags('Subscriptions')
@ApiBearerAuth()
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get()
  @PlatformOnly()
  @RequirePermissions('platform:subscriptions:manage')
  @ApiOperation({ summary: 'List all tenant subscriptions (Master Admin)' })
  listAll(@Query() query: ListSubscriptionsQueryDto) {
    return this.subscriptionsService.listAllSubscriptions(query);
  }

  @Post('assign')
  @PlatformOnly()
  @RequirePermissions('platform:subscriptions:manage')
  @ApiOperation({ summary: 'Assign a subscription plan or custom trial to a tenant (Master Admin)' })
  assignPlan(@CurrentActor() actor: AuthenticatedActor, @Body() dto: AssignSubscriptionDto) {
    return this.subscriptionsService.assignPlanByAdmin(actor.id, dto);
  }

  @Post('lifecycle/sweep')
  @PlatformOnly()
  @RequirePermissions('platform:subscriptions:manage')
  @ApiOperation({ summary: 'Run subscription lifecycle sweep (trial expiry, grace period, suspension)' })
  runSweep() {
    return this.subscriptionsService.runLifecycleSweep();
  }

  @Get('current')
  @TenantScoped({ allowSuspended: true })
  @RequirePermissions('tenant:dashboard:read')
  @ApiOperation({ summary: 'Get current tenant subscription, entitlements, and live resource usage' })
  getCurrent(@CurrentTenant() tenant: TenantContext) {
    return this.subscriptionsService.getCurrentSubscription(tenant.tenantId);
  }

  @Get('history')
  @TenantScoped({ allowSuspended: true })
  @RequirePermissions('tenant:subscription:manage')
  @ApiOperation({ summary: 'Get subscription history for current tenant' })
  getHistory(@CurrentTenant() tenant: TenantContext) {
    return this.subscriptionsService.getTenantHistory(tenant.tenantId);
  }

  @Post('change-plan')
  @TenantScoped({ allowSuspended: true })
  @RequirePermissions('tenant:subscription:manage')
  @ApiOperation({ summary: 'Upgrade, downgrade, or renew tenant subscription plan' })
  changePlan(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: ChangePlanDto,
  ) {
    return this.subscriptionsService.changePlan(tenant.tenantId, actor.id, dto);
  }

  @Post('cancel')
  @TenantScoped({ allowSuspended: true })
  @RequirePermissions('tenant:subscription:manage')
  @ApiOperation({ summary: 'Cancel current tenant subscription' })
  cancel(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CancelSubscriptionDto,
  ) {
    return this.subscriptionsService.cancelSubscription(tenant.tenantId, actor.id, dto);
  }
}
