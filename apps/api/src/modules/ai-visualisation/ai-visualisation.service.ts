import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActorType, AiJobStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EntitlementService } from '../subscriptions/entitlement.service';
import {
  AttachAiOutputToProductDto,
  CreateAiVisualisationJobDto,
} from './dto/ai-visualisation.dto';

export const AI_APPROXIMATION_DISCLAIMER =
  'AI-generated clothing previews are visual approximations only and do not guarantee exact fit, drape, color accuracy, or fabric texture.';

@Injectable()
export class AiVisualisationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly entitlementService: EntitlementService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getUsage(tenantId: string) {
    const startOfMonth = new Date();
    startOfMonth.setUTCDate(1);
    startOfMonth.setUTCHours(0, 0, 0, 0);

    const [usedThisMonth, costAgg, entitlement] = await Promise.all([
      this.prisma.aiVisualisationJob.count({
        where: { tenantId, createdAt: { gte: startOfMonth } },
      }),
      this.prisma.aiVisualisationJob.aggregate({
        where: { tenantId, createdAt: { gte: startOfMonth } },
        _sum: { estimatedCostUsd: true },
      }),
      this.entitlementService.getActiveEntitlement(tenantId),
    ]);

    const feat = entitlement.plan.features.find((f) => f.featureKey === 'AI_VISUALISATION');
    const defaultLimit = parseInt(
      this.configService.get<string>('AI_VISUALISATION_MAX_MONTHLY_JOBS_DEFAULT', '20'),
      10,
    );
    const monthlyLimit = feat?.limitValue ?? defaultLimit;

    return {
      enabledInPlan: Boolean(feat?.enabled),
      providerConfigured: this.isExternalProviderConfigured(),
      provider: this.configService.get<string>('AI_VISUALISATION_PROVIDER', 'unconfigured'),
      usedThisMonth,
      monthlyLimit,
      remainingThisMonth: Math.max(0, monthlyLimit - usedThisMonth),
      estimatedCostUsdThisMonth: Number(costAgg._sum.estimatedCostUsd ?? 0),
      disclaimer: AI_APPROXIMATION_DISCLAIMER,
    };
  }

  listJobs(tenantId: string) {
    return this.prisma.aiVisualisationJob.findMany({
      where: { tenantId },
      include: {
        product: { select: { id: true, name: true, sku: true } },
        garmentAsset: { select: { id: true, storageKey: true } },
        referenceAsset: { select: { id: true, storageKey: true } },
        outputAsset: { select: { id: true, storageKey: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async createJob(tenantId: string, actorId: string, dto: CreateAiVisualisationJobDto) {
    // 1. Mandatory consent check (especially critical when uploading a human reference photo)
    if (!dto.consentAccepted) {
      throw new BadRequestException({
        code: 'CONSENT_REQUIRED',
        message:
          'Explicit consent and visual-approximation acknowledgement are required before running AI visualisation.',
      });
    }

    // 2. Enforce monthly plan quota
    const usage = await this.getUsage(tenantId);
    if (!usage.enabledInPlan) {
      throw new ForbiddenException({
        code: 'PLAN_FEATURE_NOT_ENABLED',
        message: 'AI Clothing Visualisation is not enabled on your subscription plan.',
      });
    }
    if (usage.remainingThisMonth <= 0) {
      throw new ForbiddenException({
        code: 'AI_MONTHLY_QUOTA_EXCEEDED',
        message: `Monthly AI visualisation limit (${usage.monthlyLimit}) reached for your current plan.`,
      });
    }

    // 3. Verify uploaded garment/reference/product strictly belong to THIS tenant
    const garment = await this.prisma.fileAsset.findFirst({
      where: { id: dto.garmentAssetId, tenantId },
    });
    if (!garment) {
      throw new NotFoundException({
        code: 'GARMENT_ASSET_NOT_FOUND',
        message: 'Garment image asset does not belong to your store.',
      });
    }

    if (dto.referenceAssetId) {
      const refAsset = await this.prisma.fileAsset.findFirst({
        where: { id: dto.referenceAssetId, tenantId },
      });
      if (!refAsset) {
        throw new NotFoundException({
          code: 'REFERENCE_ASSET_NOT_FOUND',
          message: 'Reference image asset does not belong to your store.',
        });
      }
    }

    if (dto.productId) {
      const prod = await this.prisma.product.findFirst({
        where: { id: dto.productId, tenantId, deletedAt: null },
      });
      if (!prod) {
        throw new NotFoundException({
          code: 'PRODUCT_NOT_FOUND',
          message: 'Target product does not belong to your store.',
        });
      }
    }

    // 4. Backend-only provider check — never pretend live generation without configured API credentials
    if (!this.isExternalProviderConfigured()) {
      throw new ServiceUnavailableException({
        code: 'AI_PROVIDER_NOT_CONFIGURED',
        message:
          'External AI visualisation provider is not configured. Set AI_VISUALISATION_ENABLED=true, AI_VISUALISATION_API_URL, and AI_VISUALISATION_API_KEY in backend environment variables.',
      });
    }

    const provider = this.configService.get<string>('AI_VISUALISATION_PROVIDER', 'external');
    const job = await this.prisma.aiVisualisationJob.create({
      data: {
        tenantId,
        productId: dto.productId ?? null,
        requestedById: actorId,
        garmentAssetId: garment.id,
        referenceAssetId: dto.referenceAssetId ?? null,
        prompt: dto.prompt.trim(),
        consentAccepted: true,
        provider,
        status: AiJobStatus.QUEUED,
        estimatedCostUsd: 0.04,
      },
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'AI_VISUALISATION_JOB_SUBMITTED',
      resourceType: 'AiVisualisationJob',
      resourceId: job.id,
      afterJson: { provider, hasHumanReference: Boolean(dto.referenceAssetId) },
    });

    return {
      job,
      disclaimer: AI_APPROXIMATION_DISCLAIMER,
    };
  }

  async attachOutputToProduct(
    tenantId: string,
    jobId: string,
    dto: AttachAiOutputToProductDto,
  ) {
    const [job, product] = await Promise.all([
      this.prisma.aiVisualisationJob.findFirst({ where: { id: jobId, tenantId } }),
      this.prisma.product.findFirst({ where: { id: dto.productId, tenantId, deletedAt: null } }),
    ]);

    if (!job) {
      throw new NotFoundException({ code: 'AI_JOB_NOT_FOUND', message: 'AI job not found.' });
    }
    if (!product) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }
    if (!job.outputAssetId) {
      throw new BadRequestException({
        code: 'AI_OUTPUT_NOT_READY',
        message: 'This AI visualisation job does not have a generated output image yet.',
      });
    }

    return this.prisma.productImage.create({
      data: {
        tenantId,
        productId: product.id,
        fileAssetId: job.outputAssetId,
        altText: `${product.name} (AI Visual Preview)`,
        isPrimary: dto.isPrimary ?? false,
      },
    });
  }

  private isExternalProviderConfigured(): boolean {
    const enabled = this.configService.get<string>('AI_VISUALISATION_ENABLED') === 'true';
    const apiUrl = (this.configService.get<string>('AI_VISUALISATION_API_URL') || '').trim();
    const apiKey = (this.configService.get<string>('AI_VISUALISATION_API_KEY') || '').trim();
    return enabled && apiUrl.length > 0 && apiKey.length > 0;
  }
}
