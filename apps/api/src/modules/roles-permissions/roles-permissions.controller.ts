import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  PlatformOnly,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { CreateTenantRoleDto, UpdateTenantRoleDto } from './dto/roles-permissions.dto';
import { RolesPermissionsService } from './roles-permissions.service';

@ApiTags('Roles & Permissions')
@ApiBearerAuth()
@Controller('roles')
export class RolesPermissionsController {
  constructor(private readonly rolesService: RolesPermissionsService) {}

  @Get('permissions/platform')
  @PlatformOnly()
  @RequirePermissions('platform:tenants:read')
  @ApiOperation({ summary: 'List full permission catalog (Master Admin)' })
  listAllPermissions() {
    return this.rolesService.listAllPermissions();
  }

  @Get('permissions')
  @TenantScoped()
  @RequirePermissions('tenant:staff:manage')
  @ApiOperation({ summary: 'List assignable tenant-scoped permissions' })
  listTenantPermissions() {
    return this.rolesService.listTenantPermissions();
  }

  @Get()
  @TenantScoped()
  @RequirePermissions('tenant:staff:manage')
  @ApiOperation({ summary: 'List roles configured for current tenant' })
  listRoles(@CurrentTenant() tenant: TenantContext) {
    return this.rolesService.listTenantRoles(tenant.tenantId);
  }

  @Post()
  @TenantScoped()
  @RequirePermissions('tenant:staff:manage')
  @ApiOperation({ summary: 'Create a custom tenant role with tenant-scoped permissions' })
  createRole(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CreateTenantRoleDto,
  ) {
    return this.rolesService.createTenantRole(tenant.tenantId, actor.id, dto);
  }

  @Patch(':id')
  @TenantScoped()
  @RequirePermissions('tenant:staff:manage')
  @ApiOperation({ summary: 'Update a tenant role and its permissions' })
  updateRole(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: UpdateTenantRoleDto,
  ) {
    return this.rolesService.updateTenantRole(tenant.tenantId, id, actor.id, dto);
  }

  @Delete(':id')
  @TenantScoped()
  @RequirePermissions('tenant:staff:manage')
  @ApiOperation({ summary: 'Delete a non-system custom tenant role' })
  deleteRole(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
  ) {
    return this.rolesService.deleteTenantRole(tenant.tenantId, id, actor.id);
  }
}
