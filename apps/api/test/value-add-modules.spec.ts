import { describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../src/database/prisma.service';
import { AuditLogsService } from '../src/modules/audit-logs/audit-logs.service';
import { AiVisualisationService } from '../src/modules/ai-visualisation/ai-visualisation.service';
import { InstagramCampaignsService } from '../src/modules/instagram-campaigns/instagram-campaigns.service';
import { QrService } from '../src/modules/qr/qr.service';
import { EntitlementService } from '../src/modules/subscriptions/entitlement.service';

describe('Phase 7 — QR, AI Clothing Visualisation & Instagram Campaigns', () => {
  it('QrService blocks cross-tenant QR scan mismatch and resolves valid tenant product', async () => {
    const updateSpy = jest.fn<() => Promise<unknown>>().mockResolvedValue({});
    const prismaMock = {
      productQrCode: {
        findUnique: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'qr-1',
          tenantId: 'tenant-a',
          qrCodeToken: 'pvxqr_shop-a_abcd',
          scanCount: 3,
          tenant: { id: 'tenant-a', slug: 'shop-a', businessName: 'Shop A', status: 'ACTIVE' },
          product: { id: 'p1', name: 'Silk Kurta', slug: 'silk-kurta', sku: 'SK-01', sellingPrice: 1499, deletedAt: null },
          variant: null,
        }),
        update: updateSpy,
      },
    } as unknown as PrismaService;

    const qrService = new QrService(prismaMock, new ConfigService({ platformBaseDomain: 'pivexa.local' }));

    // Scanning Tenant A's QR on Tenant B's store domain is blocked!
    await expect(qrService.resolveScan('pvxqr_shop-a_abcd', 'tenant-b')).rejects.toThrow(
      ForbiddenException,
    );

    // Valid scan resolves to Shop A product & increments scanCount
    const res = await qrService.resolveScan('pvxqr_shop-a_abcd', 'tenant-a');
    expect(res.tenant.slug).toBe('shop-a');
    expect(res.product.sku).toBe('SK-01');
    expect(res.scanCount).toBe(4);
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });

  it('AiVisualisationService enforces consent, monthly plan limit, tenant asset ownership, and configured backend provider', async () => {
    const prismaMock = {
      aiVisualisationJob: {
        count: jest.fn<() => Promise<number>>().mockResolvedValue(0),
        aggregate: jest.fn<() => Promise<unknown>>().mockResolvedValue({ _sum: { estimatedCostUsd: 0 } }),
      },
      fileAsset: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'asset-1', tenantId: 'tenant-a' }),
      },
    } as unknown as PrismaService;

    const entitlementMock = {
      getActiveEntitlement: jest.fn<() => Promise<unknown>>().mockResolvedValue({
        plan: {
          features: [{ featureKey: 'AI_VISUALISATION', enabled: true, limitValue: 10 }],
        },
      }),
    } as unknown as EntitlementService;

    const unconfiguredAi = new AiVisualisationService(
      prismaMock,
      new ConfigService({ AI_VISUALISATION_ENABLED: 'false' }),
      entitlementMock,
      { record: jest.fn() } as unknown as AuditLogsService,
    );

    // 1. Rejects missing consent
    await expect(
      unconfiguredAi.createJob('tenant-a', 'owner-a', {
        garmentAssetId: 'asset-1',
        prompt: 'Studio lighting drape preview',
        consentAccepted: false,
      }),
    ).rejects.toThrow(BadRequestException);

    // 2. Rejects honestly when external AI API key is not configured
    await expect(
      unconfiguredAi.createJob('tenant-a', 'owner-a', {
        garmentAssetId: 'asset-1',
        prompt: 'Studio lighting drape preview',
        consentAccepted: true,
      }),
    ).rejects.toThrow(ServiceUnavailableException);

    // 3. Rejects cross-tenant garment asset
    (prismaMock.fileAsset.findFirst as jest.Mock).mockResolvedValueOnce(null as never);
    await expect(
      unconfiguredAi.createJob('tenant-a', 'owner-a', {
        garmentAssetId: 'asset-of-tenant-b',
        prompt: 'Studio lighting drape preview',
        consentAccepted: true,
      }),
    ).rejects.toThrow(NotFoundException);

    // 4. Rejects when monthly plan quota is exhausted
    (prismaMock.aiVisualisationJob.count as jest.Mock).mockResolvedValueOnce(10 as never);
    await expect(
      unconfiguredAi.createJob('tenant-a', 'owner-a', {
        garmentAssetId: 'asset-1',
        prompt: 'Studio lighting drape preview',
        consentAccepted: true,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('InstagramCampaignsService generates creative copy/UTM/checklist and never falsely claims Meta auto-publish', () => {
    const service = new InstagramCampaignsService(
      {} as PrismaService,
      new ConfigService({ META_GRAPH_API_ENABLED: 'false', platformBaseDomain: 'pivexa.local' }),
    );

    const copy = service.generateCreativeCopy('shop-a', {
      productName: 'Handloom Linen Shirt',
      category: 'Menswear',
      offerText: 'Flat 15% Off!',
    });

    expect(copy.caption).toContain('Handloom Linen Shirt');
    expect(copy.hashtags.length).toBeGreaterThanOrEqual(5);
    expect(copy.trackedUrl).toContain('shop-a.pivexa.local');
    expect(copy.trackedUrl).toContain('utm_source=instagram');
    expect(copy.checklist.length).toBeGreaterThan(0);
    expect(copy.metaAutoPublishAvailable).toBe(false);
  });
});
