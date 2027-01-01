import { BadRequestException, Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { UpsertTenantPaymentProviderDto } from './dto/payment-providers.dto';
import { PaymentProvidersService } from './payment-providers.service';

@ApiTags('Tenant Payment Providers')
@Controller('payment-providers')
export class PaymentProvidersController {
  constructor(private readonly paymentProvidersService: PaymentProvidersService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'List enabled customer payment methods (public keys only) for storefront' })
  listPublic(@CurrentTenant() tenant?: TenantContext) {
    if (!tenant) {
      throw new BadRequestException({
        code: 'STORE_DOMAIN_REQUIRED',
        message: 'A verified X-Store-Domain header is required.',
      });
    }
    return this.paymentProvidersService.listPublicMethods(tenant.tenantId);
  }

  @ApiBearerAuth()
  @Get()
  @TenantScoped()
  @RequirePermissions('tenant:payments:manage')
  @ApiOperation({ summary: 'List tenant customer payment gateway connections (secrets redacted)' })
  list(@CurrentTenant() tenant: TenantContext) {
    return this.paymentProvidersService.listConnections(tenant.tenantId);
  }

  @ApiBearerAuth()
  @Put(':provider')
  @TenantScoped()
  @RequirePermissions('tenant:payments:manage')
  @ApiOperation({ summary: 'Configure tenant customer payment gateway (credentials encrypted at rest)' })
  upsert(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('provider') provider: string,
    @Body() dto: UpsertTenantPaymentProviderDto,
  ) {
    return this.paymentProvidersService.upsertConnection(tenant.tenantId, actor.id, provider, dto);
  }

  @ApiBearerAuth()
  @Delete(':provider')
  @TenantScoped()
  @RequirePermissions('tenant:payments:manage')
  @ApiOperation({ summary: 'Remove tenant payment gateway connection' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('provider') provider: string,
  ) {
    return this.paymentProvidersService.deleteConnection(tenant.tenantId, actor.id, provider);
  }
}
