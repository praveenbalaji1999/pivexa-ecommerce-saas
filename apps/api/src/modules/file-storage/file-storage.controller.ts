import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { RegisterBase64FileDto } from './dto/file-storage.dto';
import { FileStorageService } from './file-storage.service';

@ApiTags('File Storage')
@ApiBearerAuth()
@Controller('files')
@TenantScoped()
export class FileStorageController {
  constructor(private readonly fileStorageService: FileStorageService) {}

  @Get()
  @RequirePermissions('tenant:dashboard:read')
  @ApiOperation({ summary: 'List tenant-scoped uploaded file assets' })
  list(@CurrentTenant() tenant: TenantContext, @Query('purpose') purpose?: string) {
    return this.fileStorageService.listAssets(tenant.tenantId, purpose);
  }

  @Post('upload')
  @RequirePermissions('tenant:products:write')
  @ApiOperation({ summary: 'Upload validated tenant-scoped image/PDF asset (storage quota enforced)' })
  upload(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: RegisterBase64FileDto,
  ) {
    return this.fileStorageService.uploadValidatedFile(tenant.tenantId, actor.id, dto);
  }

  @Delete(':id')
  @RequirePermissions('tenant:products:write')
  @ApiOperation({ summary: 'Delete a file asset owned by current tenant' })
  remove(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.fileStorageService.deleteAsset(tenant.tenantId, id);
  }
}
