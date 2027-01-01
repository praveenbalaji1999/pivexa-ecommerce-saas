import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  PlatformOnly,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { TenantContext } from '../../common/types/request-context.type';
import { AuditLogsService } from './audit-logs.service';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.dto';

@ApiTags('Audit Logs')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @PlatformOnly()
  @RequirePermissions('platform:audit:read')
  @ApiOperation({ summary: 'List platform-wide audit logs (Master Admin)' })
  listPlatform(@Query() query: ListAuditLogsQueryDto) {
    return this.auditLogsService.listPlatformLogs(query);
  }

  @Get('tenant')
  @TenantScoped()
  @RequirePermissions('tenant:audit:read')
  @ApiOperation({ summary: 'List audit logs strictly scoped to the current tenant' })
  listTenant(@CurrentTenant() tenant: TenantContext, @Query() query: ListAuditLogsQueryDto) {
    return this.auditLogsService.listTenantLogs(tenant.tenantId, query);
  }
}
