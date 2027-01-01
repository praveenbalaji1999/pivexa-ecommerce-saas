import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { RequireQuota } from '../../common/decorators/entitlement.decorators';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { InviteStaffDto, UpdateStaffMembershipDto } from './dto/memberships.dto';
import { MembershipsService } from './memberships.service';

@ApiTags('Tenant Memberships')
@ApiBearerAuth()
@Controller('tenant-memberships')
@TenantScoped()
export class MembershipsController {
  constructor(private readonly membershipsService: MembershipsService) {}

  @Get()
  @RequirePermissions('tenant:staff:manage')
  @ApiOperation({ summary: 'List staff members for current tenant' })
  listStaff(@CurrentTenant() tenant: TenantContext) {
    return this.membershipsService.listStaff(tenant.tenantId);
  }

  @Post()
  @RequirePermissions('tenant:staff:manage')
  @RequireQuota('staff')
  @ApiOperation({ summary: 'Invite or add staff member with tenant roles (plan-limit enforced)' })
  inviteStaff(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: InviteStaffDto,
  ) {
    return this.membershipsService.inviteStaff(tenant.tenantId, actor.id, dto);
  }

  @Patch(':id')
  @RequirePermissions('tenant:staff:manage')
  @ApiOperation({ summary: 'Update staff member roles or status' })
  updateStaff(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: UpdateStaffMembershipDto,
  ) {
    return this.membershipsService.updateStaff(tenant.tenantId, id, actor.id, dto);
  }

  @Delete(':id')
  @RequirePermissions('tenant:staff:manage')
  @ApiOperation({ summary: 'Remove staff member from current tenant' })
  removeStaff(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
  ) {
    return this.membershipsService.removeStaff(tenant.tenantId, id, actor.id);
  }
}
