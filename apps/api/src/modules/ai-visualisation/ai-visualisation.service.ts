import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActorType, AiJobStatus } from '@prisma/client';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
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
          'External AI visualisation provider is not configured. Set AI_VISUALISATION_ENABLED=true, AI_VISUALISATION_PROVIDER=gemini (or external), AI_VISUALISATION_API_KEY in backend .env.',
      });
    }

    const provider = this.configService.get<string>('AI_VISUALISATION_PROVIDER', 'gemini');
    let job = await this.prisma.aiVisualisationJob.create({
      data: {
        tenantId,
        productId: dto.productId ?? null,
        requestedById: actorId,
        garmentAssetId: garment.id,
        referenceAssetId: dto.referenceAssetId ?? null,
        prompt: dto.prompt.trim(),
        consentAccepted: true,
        provider,
        status: AiJobStatus.PROCESSING,
        estimatedCostUsd: 0.04,
      },
    });

    if (provider.toLowerCase() === 'gemini' || provider.toLowerCase() === 'huggingface') {
      try {
        const generated =
          provider.toLowerCase() === 'huggingface'
            ? await this.runHuggingFaceIdmVton(
                tenantId,
                actorId,
                garment,
                dto.referenceAssetId ?? null,
                dto.prompt.trim(),
              )
            : await this.runGeminiVirtualTryOn(
                tenantId,
                actorId,
                garment,
                dto.referenceAssetId ?? null,
                dto.prompt.trim(),
              );
        job = await this.prisma.aiVisualisationJob.update({
          where: { id: job.id },
          data: { status: AiJobStatus.COMPLETED, outputAssetId: generated.id },
          include: {
            garmentAsset: { select: { id: true, storageKey: true } },
            referenceAsset: { select: { id: true, storageKey: true } },
            outputAsset: { select: { id: true, storageKey: true } },
          },
        });
      } catch (err) {
        await this.prisma.aiVisualisationJob.update({
          where: { id: job.id },
          data: { status: AiJobStatus.FAILED, errorMessage: (err as Error).message.slice(0, 280) },
        });
        throw new BadRequestException({
          code: 'AI_GENERATION_FAILED',
          message: `AI Try-On provider error: ${(err as Error).message}`,
        });
      }
    }

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'AI_VISUALISATION_JOB_SUBMITTED',
      resourceType: 'AiVisualisationJob',
      resourceId: job.id,
      afterJson: { provider, status: job.status, hasHumanReference: Boolean(dto.referenceAssetId) },
    });

    return {
      job,
      disclaimer: AI_APPROXIMATION_DISCLAIMER,
    };
  }

  private async runHuggingFaceIdmVton(
    tenantId: string,
    actorId: string,
    garment: { storageKey: string; mimeType: string },
    referenceAssetId: string | null,
    prompt: string,
  ) {
    const token = (this.configService.get<string>('AI_VISUALISATION_API_KEY') || '').trim();
    const garmentBytes = await fs.readFile(path.resolve(process.cwd(), 'uploads', garment.storageKey));

    let humanBytes: Buffer;
    let humanMime = 'image/jpeg';
    if (referenceAssetId) {
      const refAsset = await this.prisma.fileAsset.findFirst({
        where: { id: referenceAssetId, tenantId },
      });
      if (!refAsset) {
        throw new Error('Human reference image asset not found.');
      }
      humanBytes = await fs.readFile(path.resolve(process.cwd(), 'uploads', refAsset.storageKey));
      humanMime = refAsset.mimeType;
    } else {
      // Use default editorial studio model image if merchant didn't upload a human reference photo
      const fallbackModelPaths = [
        path.resolve(process.cwd(), 'apps/web/storefront/public/images/PVX-KUR-002.jpg'),
        path.resolve(process.cwd(), '../web/storefront/public/images/PVX-KUR-002.jpg'),
      ];
      let loaded: Buffer | null = null;
      for (const fp of fallbackModelPaths) {
        try {
          loaded = await fs.readFile(fp);
          break;
        } catch {
          // try next path
        }
      }
      if (!loaded) {
        throw new Error('Please upload a Human Model Reference photo for Virtual Try-On.');
      }
      humanBytes = loaded;
    }

    const customHost = (this.configService.get<string>('AI_VISUALISATION_API_URL') || '').trim();
    const hosts = customHost
      ? [customHost.replace(/\/$/, '')]
      : ['https://yisol-idm-vton.hf.space', 'https://nymbo-virtual-try-on.hf.space'];

    let lastError = 'Virtual Try-On Space unavailable.';
    for (const host of hosts) {
      try {
        const uploadFile = async (bytes: Buffer, mime: string, filename: string) => {
          const form = new FormData();
          form.append('files', new Blob([new Uint8Array(bytes)], { type: mime }), filename);
          const upRes = await fetch(`${host}/upload`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: form,
          });
          if (!upRes.ok) {
            throw new Error(`Upload failed (${upRes.status})`);
          }
          const paths = (await upRes.json()) as string[];
          if (!paths?.[0]) throw new Error('Gradio upload returned empty path');
          return paths[0];
        };

        const [humanPath, garmPath] = await Promise.all([
          uploadFile(humanBytes, humanMime, 'human.jpg'),
          uploadFile(garmentBytes, garment.mimeType, 'garment.jpg'),
        ]);

        const callRes = await fetch(`${host}/call/tryon`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            data: [
              {
                background: { path: humanPath, meta: { _type: 'gradio.FileData' } },
                layers: [],
                composite: null,
              },
              { path: garmPath, meta: { _type: 'gradio.FileData' } },
              prompt,
              true,
              false,
              25,
              42,
            ],
          }),
        });
        if (!callRes.ok) {
          throw new Error(`Try-On call failed (${callRes.status})`);
        }
        const { event_id: eventId } = (await callRes.json()) as { event_id?: string };
        if (!eventId) throw new Error('Try-On Space did not return event_id');

        const sseRes = await fetch(`${host}/call/tryon/${encodeURIComponent(eventId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const sseText = await sseRes.text();
        if (sseText.includes('event: error')) {
          const errMatch = sseText.match(/event:\s*error[\r\n]+data:\s*([^\r\n]+)/);
          throw new Error(errMatch?.[1] || 'GPU Space returned an error (daily ZeroGPU quota or busy).');
        }
        const completeMatch = sseText.match(/event:\s*complete[\r\n]+data:\s*([^\r\n]+)/);
        if (!completeMatch?.[1]) {
          throw new Error('Try-On Space did not return a completed image.');
        }

        const outputs = JSON.parse(completeMatch[1]) as Array<{ url?: string; path?: string }>;
        const outUrl = outputs?.[0]?.url || (outputs?.[0]?.path ? `${host}/file=${outputs[0].path}` : null);
        if (!outUrl) throw new Error('Try-On output URL missing.');

        const imgRes = await fetch(outUrl, { headers: { Authorization: `Bearer ${token}` } });
        if (!imgRes.ok) throw new Error(`Failed to download generated image (${imgRes.status})`);
        const outBuffer = Buffer.from(await imgRes.arrayBuffer());
        const outMime = imgRes.headers.get('content-type') || 'image/png';
        const ext = outMime.includes('jpeg') ? 'jpg' : outMime.includes('webp') ? 'webp' : 'png';

        const storageKey = `tenants/${tenantId}/ai_output/${crypto.randomUUID()}.${ext}`;
        const fullPath = path.resolve(process.cwd(), 'uploads', storageKey);
        await fs.mkdir(path.dirname(fullPath), { recursive: true });
        await fs.writeFile(fullPath, outBuffer);

        return this.prisma.fileAsset.create({
          data: {
            tenantId,
            storageKey,
            bucket: this.configService.get<string>('STORAGE_BUCKET', 'pivexa-assets'),
            originalName: `ai-tryon-${Date.now()}.${ext}`,
            mimeType: outMime,
            sizeBytes: outBuffer.length,
            purpose: 'ai_output',
            uploadedById: actorId,
          },
        });
      } catch (e) {
        lastError = (e as Error).message;
      }
    }

    throw new Error(lastError);
  }

  private async runGeminiVirtualTryOn(
    tenantId: string,
    actorId: string,
    garment: { storageKey: string; mimeType: string },
    referenceAssetId: string | null,
    prompt: string,
  ) {
    const apiKey = (this.configService.get<string>('AI_VISUALISATION_API_KEY') || '').trim();
    const model = (
      this.configService.get<string>('AI_VISUALISATION_MODEL') || 'gemini-2.5-flash-image'
    ).trim();
    const endpoint =
      (this.configService.get<string>('AI_VISUALISATION_API_URL') || '').trim() ||
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const garmentBytes = await fs.readFile(path.resolve(process.cwd(), 'uploads', garment.storageKey));
    const parts: Array<Record<string, unknown>> = [
      {
        text: `Generate a realistic, high-fashion e-commerce studio photograph of the person (if provided, otherwise an editorial fashion model) wearing the exact garment shown in the clothing image. Preserve garment design and pattern faithfully. Styling instructions: ${prompt}`,
      },
      {
        inlineData: {
          mimeType: garment.mimeType,
          data: garmentBytes.toString('base64'),
        },
      },
    ];

    if (referenceAssetId) {
      const refAsset = await this.prisma.fileAsset.findFirst({
        where: { id: referenceAssetId, tenantId },
      });
      if (refAsset) {
        const refBytes = await fs.readFile(path.resolve(process.cwd(), 'uploads', refAsset.storageKey));
        parts.push({
          inlineData: {
            mimeType: refAsset.mimeType,
            data: refBytes.toString('base64'),
          },
        });
      }
    }

    const res = await fetch(`${endpoint}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
      }),
    });

    const data = (await res.json()) as any;
    if (!res.ok) {
      throw new Error(data?.error?.message || `Gemini API returned HTTP ${res.status}`);
    }

    const outParts: any[] = data?.candidates?.[0]?.content?.parts || [];
    const imgPart = outParts.find((p) => p?.inlineData?.data);
    if (!imgPart?.inlineData?.data) {
      throw new Error('Gemini API did not return an image output. Verify model supports image generation.');
    }

    const outMime: string = imgPart.inlineData.mimeType || 'image/png';
    const ext = outMime.includes('jpeg') ? 'jpg' : outMime.includes('webp') ? 'webp' : 'png';
    const outBuffer = Buffer.from(imgPart.inlineData.data, 'base64');
    const storageKey = `tenants/${tenantId}/ai_output/${crypto.randomUUID()}.${ext}`;
    const fullPath = path.resolve(process.cwd(), 'uploads', storageKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, outBuffer);

    return this.prisma.fileAsset.create({
      data: {
        tenantId,
        storageKey,
        bucket: this.configService.get<string>('STORAGE_BUCKET', 'pivexa-assets'),
        originalName: `ai-tryon-${Date.now()}.${ext}`,
        mimeType: outMime,
        sizeBytes: outBuffer.length,
        purpose: 'ai_output',
        uploadedById: actorId,
      },
    });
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
    const provider = (this.configService.get<string>('AI_VISUALISATION_PROVIDER') || '').trim().toLowerCase();
    const apiUrl = (this.configService.get<string>('AI_VISUALISATION_API_URL') || '').trim();
    const apiKey = (this.configService.get<string>('AI_VISUALISATION_API_KEY') || '').trim();
    if (!enabled || !apiKey) return false;
    return provider === 'gemini' || provider === 'huggingface' || apiUrl.length > 0;
  }
}
