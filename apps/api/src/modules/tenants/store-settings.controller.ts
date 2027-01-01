import { BadRequestException, Body, Controller, Get, Optional, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ActorType, Prisma } from '@prisma/client';
import {
  CurrentActor,
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { PrismaService } from '../../database/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { RealtimeEventsService } from '../realtime/realtime-events.service';
import { UpdateStoreSettingDto } from './dto/store-settings.dto';

@ApiTags('Store Settings')
@Controller('store-settings')
export class StoreSettingsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    @Optional() private readonly realtime?: RealtimeEventsService,
  ) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Get public storefront branding resolved from verified X-Store-Domain' })
  async getPublicSettings(@CurrentTenant() tenant?: TenantContext) {
    if (!tenant) {
      throw new BadRequestException({
        code: 'STORE_DOMAIN_REQUIRED',
        message: 'A verified X-Store-Domain header is required.',
      });
    }
    return this.prisma.storeSetting.findUnique({
      where: { tenantId: tenant.tenantId },
      select: {
        storeName: true,
        tagline: true,
        primaryColor: true,
        secondaryColor: true,
        currency: true,
        taxEnabled: true,
        defaultTaxRate: true,
        supportEmail: true,
        supportPhone: true,
        seoTitle: true,
        seoDescription: true,
        socialLinksJson: true,
        bannerConfigJson: true,
      },
    });
  }

  @ApiBearerAuth()
  @Get()
  @TenantScoped()
  @RequirePermissions('tenant:dashboard:read')
  @ApiOperation({ summary: 'Get store settings for current tenant' })
  getSettings(@CurrentTenant() tenant: TenantContext) {
    return this.prisma.storeSetting.findUnique({
      where: { tenantId: tenant.tenantId },
    });
  }

  @ApiBearerAuth()
  @Patch()
  @TenantScoped()
  @RequirePermissions('tenant:settings:manage')
  @ApiOperation({ summary: 'Update store branding, currency, tax, and SEO settings' })
  async updateSettings(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: UpdateStoreSettingDto,
  ) {
    const updated = await this.prisma.storeSetting.upsert({
      where: { tenantId: tenant.tenantId },
      create: {
        tenantId: tenant.tenantId,
        storeName: dto.storeName?.trim() || tenant.slug,
        tagline: dto.tagline?.trim(),
        primaryColor: dto.primaryColor || '#0F172A',
        secondaryColor: dto.secondaryColor || '#2563EB',
        currency: (dto.currency || 'INR').toUpperCase(),
        timezone: dto.timezone || 'Asia/Kolkata',
        taxEnabled: dto.taxEnabled ?? true,
        defaultTaxRate: dto.defaultTaxRate ?? 0,
        supportEmail: dto.supportEmail,
        supportPhone: dto.supportPhone,
        seoTitle: dto.seoTitle,
        seoDescription: dto.seoDescription,
        socialLinksJson: (dto.socialLinksJson ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        bannerConfigJson: (dto.bannerConfigJson ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      },
      update: {
        ...(dto.storeName !== undefined ? { storeName: dto.storeName.trim() } : {}),
        ...(dto.tagline !== undefined ? { tagline: dto.tagline.trim() } : {}),
        ...(dto.logoAssetId !== undefined ? { logoAssetId: dto.logoAssetId } : {}),
        ...(dto.faviconAssetId !== undefined ? { faviconAssetId: dto.faviconAssetId } : {}),
        ...(dto.primaryColor !== undefined ? { primaryColor: dto.primaryColor } : {}),
        ...(dto.secondaryColor !== undefined ? { secondaryColor: dto.secondaryColor } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency.toUpperCase() } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
        ...(dto.taxEnabled !== undefined ? { taxEnabled: dto.taxEnabled } : {}),
        ...(dto.defaultTaxRate !== undefined ? { defaultTaxRate: dto.defaultTaxRate } : {}),
        ...(dto.supportEmail !== undefined ? { supportEmail: dto.supportEmail } : {}),
        ...(dto.supportPhone !== undefined ? { supportPhone: dto.supportPhone } : {}),
        ...(dto.seoTitle !== undefined ? { seoTitle: dto.seoTitle } : {}),
        ...(dto.seoDescription !== undefined ? { seoDescription: dto.seoDescription } : {}),
        ...(dto.socialLinksJson !== undefined
          ? { socialLinksJson: dto.socialLinksJson as Prisma.InputJsonValue }
          : {}),
        ...(dto.bannerConfigJson !== undefined
          ? { bannerConfigJson: dto.bannerConfigJson as Prisma.InputJsonValue }
          : {}),
      },
    });

    await this.auditLogs.record({
      tenantId: tenant.tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId: actor.id,
      action: 'STORE_SETTINGS_UPDATED',
      resourceType: 'StoreSetting',
      resourceId: updated.id,
    });

    this.realtime?.emitStoreSettingsUpdated(tenant.tenantId);
    return updated;
  }
}
