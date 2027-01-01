import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { TenantStatus } from '@prisma/client';
import {
  CurrentActor,
  PlatformOnly,
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import {
  AuthenticatedActor,
  PivexaRequest,
  TenantContext,
} from '../../common/types/request-context.type';
import {
  ChangeTenantStatusDto,
  ListTenantsQueryDto,
  RegisterTenantDto,
  StartImpersonationDto,
  UpdateOnboardingDto,
  UpdateTenantDto,
} from './dto/tenants.dto';
import { TenantsService } from './tenants.service';

@ApiTags('Tenants')
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  @ApiOperation({ summary: 'Self-registration for new business owner & tenant store' })
  register(@Body() dto: RegisterTenantDto, @Req() req: PivexaRequest) {
    return this.tenantsService.registerTenant(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth()
  @Get('current')
  @TenantScoped({ allowSuspended: true })
  @RequirePermissions('tenant:dashboard:read')
  @ApiOperation({ summary: 'Get current verified tenant profile & usage' })
  getCurrentTenant(@CurrentTenant() tenant: TenantContext) {
    return this.tenantsService.getTenantProfile(tenant.tenantId);
  }

  @ApiBearerAuth()
  @Patch('current/onboarding')
  @TenantScoped()
  @RequirePermissions('tenant:settings:manage')
  @ApiOperation({ summary: 'Update onboarding progress for current tenant' })
  updateOnboarding(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: UpdateOnboardingDto,
  ) {
    return this.tenantsService.updateOnboarding(tenant.tenantId, dto);
  }

  @ApiBearerAuth()
  @Get()
  @PlatformOnly()
  @RequirePermissions('platform:tenants:read')
  @ApiOperation({ summary: 'List all registered tenants (Master Admin)' })
  listTenants(@Query() query: ListTenantsQueryDto) {
    return this.tenantsService.listTenants(query);
  }

  @ApiBearerAuth()
  @Post()
  @PlatformOnly()
  @RequirePermissions('platform:tenants:write')
  @ApiOperation({ summary: 'Register a new tenant on behalf of a business (Master Admin)' })
  createTenant(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: RegisterTenantDto,
    @Req() req: PivexaRequest,
  ) {
    return this.tenantsService.registerTenant(
      dto,
      {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.requestId,
      },
      actor.id,
    );
  }

  @ApiBearerAuth()
  @Get(':id')
  @PlatformOnly()
  @RequirePermissions('platform:tenants:read')
  @ApiOperation({ summary: 'View full tenant profile, domains, subscription, and usage (Master Admin)' })
  getTenantById(@Param('id') id: string) {
    return this.tenantsService.getTenantProfile(id);
  }

  @ApiBearerAuth()
  @Patch(':id')
  @PlatformOnly()
  @RequirePermissions('platform:tenants:write')
  @ApiOperation({ summary: 'Edit tenant information (Master Admin)' })
  updateTenant(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: UpdateTenantDto,
    @Req() req: PivexaRequest,
  ) {
    return this.tenantsService.updateTenant(id, actor.id, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth()
  @Post(':id/approve')
  @PlatformOnly()
  @RequirePermissions('platform:tenants:write')
  @ApiOperation({ summary: 'Approve and activate a pending tenant (Master Admin)' })
  approveTenant(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: ChangeTenantStatusDto,
    @Req() req: PivexaRequest,
  ) {
    return this.tenantsService.transitionStatus(id, TenantStatus.ACTIVE, actor.id, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth()
  @Post(':id/activate')
  @PlatformOnly()
  @RequirePermissions('platform:tenants:write')
  @ApiOperation({ summary: 'Activate or reactivate a tenant (Master Admin)' })
  activateTenant(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: ChangeTenantStatusDto,
    @Req() req: PivexaRequest,
  ) {
    return this.tenantsService.transitionStatus(id, TenantStatus.ACTIVE, actor.id, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth()
  @Post(':id/suspend')
  @PlatformOnly()
  @RequirePermissions('platform:tenants:write')
  @ApiOperation({ summary: 'Suspend a tenant with audit reason (Master Admin)' })
  suspendTenant(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: ChangeTenantStatusDto,
    @Req() req: PivexaRequest,
  ) {
    return this.tenantsService.transitionStatus(id, TenantStatus.SUSPENDED, actor.id, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth()
  @Post(':id/block')
  @PlatformOnly()
  @RequirePermissions('platform:tenants:write')
  @ApiOperation({ summary: 'Block a tenant with audit reason (Master Admin)' })
  blockTenant(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: ChangeTenantStatusDto,
    @Req() req: PivexaRequest,
  ) {
    return this.tenantsService.transitionStatus(id, TenantStatus.BLOCKED, actor.id, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth()
  @Post(':id/impersonate')
  @PlatformOnly()
  @RequirePermissions('platform:support:impersonate')
  @ApiOperation({ summary: 'Start time-bounded audited support impersonation session (Master Admin)' })
  startImpersonation(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: StartImpersonationDto,
    @Req() req: PivexaRequest,
  ) {
    return this.tenantsService.startSupportImpersonation(actor.id, actor.email, id, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth()
  @Delete('impersonation/:sessionId')
  @PlatformOnly()
  @RequirePermissions('platform:support:impersonate')
  @ApiOperation({ summary: 'End an active audited support impersonation session' })
  endImpersonation(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('sessionId') sessionId: string,
    @Req() req: PivexaRequest,
  ) {
    return this.tenantsService.endSupportImpersonation(actor.id, sessionId, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }
}
