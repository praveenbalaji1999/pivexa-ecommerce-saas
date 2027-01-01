import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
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

  @Post('upload-media')
  @RequirePermissions('tenant:settings:manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Upload tenant-scoped banner video (MP4/WebM up to 50MB) or banner image' })
  uploadMedia(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @UploadedFile() file: { originalname: string; mimetype: string; buffer: Buffer; size: number },
    @Query('purpose') purpose?: string,
  ) {
    return this.fileStorageService.uploadMultipartMedia(tenant.tenantId, actor.id, file, purpose || 'store_banner');
  }

  @Delete(':id')
  @RequirePermissions('tenant:products:write')
  @ApiOperation({ summary: 'Delete a file asset owned by current tenant' })
  remove(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.fileStorageService.deleteAsset(tenant.tenantId, id);
  }
}
