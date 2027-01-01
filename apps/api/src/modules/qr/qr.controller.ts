import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { RequireFeature } from '../../common/decorators/entitlement.decorators';
import { TenantContext } from '../../common/types/request-context.type';
import { BatchPrintQrLabelsDto, GenerateProductQrDto, QrLabelFormat } from './dto/qr.dto';
import { QrService } from './qr.service';

@ApiTags('QR Code Management')
@Controller('qr')
export class QrController {
  constructor(private readonly qrService: QrService) {}

  @Public()
  @Get('scan/:token')
  @ApiOperation({ summary: 'Validate & resolve a product QR code token strictly to its owning tenant' })
  scan(@Param('token') token: string, @CurrentTenant() tenant?: TenantContext) {
    return this.qrService.resolveScan(token, tenant?.tenantId);
  }

  @ApiBearerAuth()
  @Get()
  @TenantScoped()
  @RequirePermissions('tenant:qr:manage')
  @ApiOperation({ summary: 'List generated product QR codes for current tenant' })
  list(@CurrentTenant() tenant: TenantContext) {
    return this.qrService.listTenantQrCodes(tenant.tenantId);
  }

  @ApiBearerAuth()
  @Post('generate')
  @TenantScoped()
  @RequirePermissions('tenant:qr:manage')
  @RequireFeature('QR_CODES')
  @ApiOperation({ summary: 'Generate unique tenant-scoped QR code for a product or variant' })
  generate(@CurrentTenant() tenant: TenantContext, @Body() dto: GenerateProductQrDto) {
    return this.qrService.generateForProduct(tenant.tenantId, tenant.slug, dto);
  }

  @ApiBearerAuth()
  @Post('labels/batch')
  @TenantScoped()
  @RequirePermissions('tenant:qr:manage')
  @RequireFeature('QR_CODES')
  @ApiOperation({ summary: 'Generate a multi-product printable QR sticker sheet or thermal roll batch' })
  getBatchLabels(@CurrentTenant() tenant: TenantContext, @Body() dto: BatchPrintQrLabelsDto) {
    return this.qrService.getBatchPrintableLabels(tenant.tenantId, tenant.slug, dto);
  }

  @ApiBearerAuth()
  @Get(':id/label')
  @TenantScoped()
  @RequirePermissions('tenant:qr:manage')
  @RequireFeature('QR_CODES')
  @ApiOperation({ summary: 'Generate printable SVG, PNG & HTML QR label in requested label size' })
  getLabel(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Query('format') format?: QrLabelFormat,
    @Query('copies') copies?: string,
  ) {
    const parsedCopies = copies ? parseInt(copies, 10) : undefined;
    return this.qrService.getPrintableLabel(
      tenant.tenantId,
      tenant.slug,
      id,
      format,
      Number.isFinite(parsedCopies) ? parsedCopies : undefined,
    );
  }

  @ApiBearerAuth()
  @Delete(':id')
  @TenantScoped()
  @RequirePermissions('tenant:qr:manage')
  @ApiOperation({ summary: 'Delete a generated product QR code for the current tenant' })
  remove(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.qrService.deleteQrCode(tenant.tenantId, id);
  }
}
