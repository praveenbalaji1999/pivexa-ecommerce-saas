import { Body, Controller, Get, Headers, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RawBodyRequest } from '@nestjs/common';
import { Request } from 'express';
import {
  CurrentActor,
  PlatformOnly,
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import {
  CreateSubscriptionCheckoutDto,
  ManualMarkPaidDto,
  VerifySubscriptionPaymentDto,
} from './dto/platform-billing.dto';
import { PlatformBillingService } from './platform-billing.service';

@ApiTags('Platform Billing (PIVEXA SaaS)')
@Controller('platform-billing')
export class PlatformBillingController {
  constructor(private readonly billingService: PlatformBillingService) {}

  @ApiBearerAuth()
  @Get('analytics')
  @PlatformOnly()
  @RequirePermissions('platform:dashboard:read')
  @ApiOperation({ summary: 'Real-time database platform analytics (MRR, ARR, tenants, plans)' })
  getAnalytics() {
    return this.billingService.getPlatformAnalytics();
  }

  @ApiBearerAuth()
  @Get('invoices')
  @PlatformOnly()
  @RequirePermissions('platform:billing:read')
  @ApiOperation({ summary: 'List all platform subscription invoices (Master Admin)' })
  listAllInvoices(@Query() query: PaginationQueryDto) {
    return this.billingService.listInvoices(query);
  }

  @ApiBearerAuth()
  @Get('invoices/tenant')
  @TenantScoped({ allowSuspended: true })
  @RequirePermissions('tenant:subscription:manage')
  @ApiOperation({ summary: 'List subscription invoices for current tenant' })
  listTenantInvoices(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: PaginationQueryDto,
  ) {
    return this.billingService.listInvoices(query, tenant.tenantId);
  }

  @ApiBearerAuth()
  @Post('invoices/:id/mark-paid')
  @PlatformOnly()
  @RequirePermissions('platform:subscriptions:manage')
  @ApiOperation({ summary: 'Manually mark a platform subscription invoice as paid (Master Admin)' })
  markInvoicePaid(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: ManualMarkPaidDto,
  ) {
    return this.billingService.markInvoicePaidManually(actor.id, id, dto);
  }

  @ApiBearerAuth()
  @Get('payments')
  @PlatformOnly()
  @RequirePermissions('platform:billing:read')
  @ApiOperation({ summary: 'List all platform SaaS payments (Master Admin)' })
  listAllPayments(@Query() query: PaginationQueryDto) {
    return this.billingService.listPayments(query);
  }

  @ApiBearerAuth()
  @Get('payments/tenant')
  @TenantScoped({ allowSuspended: true })
  @RequirePermissions('tenant:subscription:manage')
  @ApiOperation({ summary: 'List platform subscription payment history for current tenant' })
  listTenantPayments(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: PaginationQueryDto,
  ) {
    return this.billingService.listPayments(query, tenant.tenantId);
  }

  @ApiBearerAuth()
  @Post('checkout')
  @TenantScoped({ allowSuspended: true })
  @RequirePermissions('tenant:subscription:manage')
  @ApiOperation({ summary: 'Create server-side payment order for a SaaS subscription invoice' })
  createCheckout(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CreateSubscriptionCheckoutDto,
  ) {
    return this.billingService.createCheckoutOrder(tenant.tenantId, actor.id, dto);
  }

  @ApiBearerAuth()
  @Post('verify')
  @TenantScoped({ allowSuspended: true })
  @RequirePermissions('tenant:subscription:manage')
  @ApiOperation({ summary: 'Verify platform subscription payment signature server-side and activate' })
  verifyPayment(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: VerifySubscriptionPaymentDto,
  ) {
    return this.billingService.verifyPayment(tenant.tenantId, actor.id, dto);
  }

  @Public()
  @Post('webhooks/:provider')
  @ApiOperation({ summary: 'Verified, idempotent webhook receiver for PIVEXA SaaS billing providers' })
  handleWebhook(
    @Param('provider') provider: string,
    @Req() req: RawBodyRequest<Request>,
    @Body() body: Record<string, unknown>,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(body ?? {}));
    return this.billingService.handlePlatformWebhook(provider, rawBody, body ?? {}, headers);
  }
}
