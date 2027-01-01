import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { RequireFeature } from '../../common/decorators/entitlement.decorators';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { AddCustomDomainDto } from './dto/tenant-domains.dto';
import { TenantDomainsService } from './tenant-domains.service';

@ApiTags('Tenant Domains')
@Controller('tenant-domains')
export class TenantDomainsController {
  constructor(private readonly domainsService: TenantDomainsService) {}

  @Public()
  @Get('resolve')
  @ApiOperation({ summary: 'Resolve public storefront branding from a verified store domain' })
  resolvePublic(@Query('domain') domain: string) {
    return this.domainsService.resolvePublicStorefront(domain || '');
  }

  @ApiBearerAuth()
  @Get()
  @TenantScoped()
  @RequirePermissions('tenant:settings:manage')
  @ApiOperation({ summary: 'List domains configured for current tenant' })
  listDomains(@CurrentTenant() tenant: TenantContext) {
    return this.domainsService.listDomains(tenant.tenantId);
  }

  @ApiBearerAuth()
  @Post()
  @TenantScoped()
  @RequirePermissions('tenant:settings:manage')
  @RequireFeature('CUSTOM_DOMAIN')
  @ApiOperation({ summary: 'Register a custom domain for current tenant (plan-gated)' })
  addCustomDomain(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: AddCustomDomainDto,
  ) {
    return this.domainsService.addCustomDomain(tenant.tenantId, actor.id, dto);
  }

  @ApiBearerAuth()
  @Post(':id/verify')
  @TenantScoped()
  @RequirePermissions('tenant:settings:manage')
  @ApiOperation({ summary: 'Mark a tenant custom domain as verified' })
  verifyDomain(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
  ) {
    return this.domainsService.verifyDomain(tenant.tenantId, id, actor.id);
  }

  @ApiBearerAuth()
  @Post(':id/primary')
  @TenantScoped()
  @RequirePermissions('tenant:settings:manage')
  @ApiOperation({ summary: 'Set a verified domain as the primary store domain' })
  setPrimary(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
  ) {
    return this.domainsService.setPrimaryDomain(tenant.tenantId, id, actor.id);
  }

  @ApiBearerAuth()
  @Delete(':id')
  @TenantScoped()
  @RequirePermissions('tenant:settings:manage')
  @ApiOperation({ summary: 'Remove a non-primary custom domain for current tenant' })
  removeDomain(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
  ) {
    return this.domainsService.removeDomain(tenant.tenantId, id, actor.id);
  }
}
