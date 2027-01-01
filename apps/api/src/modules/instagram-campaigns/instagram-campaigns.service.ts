import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { slugify } from '../../common/utils/crypto.util';
import {
  CreateInstagramCampaignDto,
  GenerateInstagramCopyDto,
  UpdateInstagramCampaignStatusDto,
} from './dto/instagram-campaigns.dto';

const DEFAULT_AD_SETUP_CHECKLIST = [
  { step: 'Verify creative aspect ratio (1:1 Feed 1080x1080 or 4:5 Portrait 1080x1350 / 9:16 Reels)', done: false },
  { step: 'Connect Meta Business Portfolio & Instagram Professional Account in Meta Ads Manager', done: false },
  { step: 'Configure landing URL with generated UTM parameters', done: false },
  { step: 'Verify product stock availability before launching paid reach', done: false },
  { step: 'Set daily budget cap and conversion objective in Meta Ads Manager', done: false },
];

@Injectable()
export class InstagramCampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  isMetaAutoPublishAvailable(): boolean {
    return (
      this.configService.get<string>('META_GRAPH_API_ENABLED') === 'true' &&
      Boolean(this.configService.get<string>('META_APP_ID')) &&
      Boolean(this.configService.get<string>('META_APP_SECRET'))
    );
  }

  generateCreativeCopy(tenantSlug: string, dto: GenerateInstagramCopyDto) {
    const cleanName = dto.productName.trim();
    const categoryTag = dto.category ? slugify(dto.category).replace(/-/g, '') : 'style';
    const utmCampaign = slugify(`${cleanName}-${new Date().toISOString().slice(0, 7)}`);
    const offer = dto.offerText?.trim() ? `${dto.offerText.trim()} ` : '';
    const audience = dto.targetAudience?.trim() || 'modern shoppers';

    const caption = `${offer}Meet ${cleanName} — crafted for ${audience}. Shop directly from our store via the link in bio and enjoy fast delivery.`;
    const hashtags = [
      `#${slugify(cleanName).replace(/-/g, '')}`,
      `#${categoryTag}`,
      `#${slugify(tenantSlug).replace(/-/g, '')}`,
      '#shoponline',
      '#newarrival',
      '#ootd',
      '#smallbusiness',
    ];

    const baseDomain = this.configService.get<string>('platformBaseDomain', 'pivexa.local');
    const trackedUrl = `https://${tenantSlug}.${baseDomain}/catalog?utm_source=instagram&utm_medium=paid_social&utm_campaign=${utmCampaign}`;

    return {
      caption,
      hashtags,
      briefText: `Highlight ${cleanName} with natural lighting, clear fabric/detail close-up, and direct CTA linking to ${trackedUrl}.`,
      utmCampaign,
      trackedUrl,
      checklist: DEFAULT_AD_SETUP_CHECKLIST,
      metaAutoPublishAvailable: this.isMetaAutoPublishAvailable(),
      publishingNote: this.isMetaAutoPublishAvailable()
        ? 'Meta Graph API credentials detected.'
        : 'Manual campaign publishing required: Meta Marketing API app credentials and OAuth permissions are not configured.',
    };
  }

  list(tenantId: string) {
    return this.prisma.instagramCampaign.findMany({
      where: { tenantId },
      include: {
        product: { select: { id: true, name: true, sku: true } },
        creativeAsset: { select: { id: true, storageKey: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(tenantId: string, dto: CreateInstagramCampaignDto) {
    if (dto.productId) {
      const prod = await this.prisma.product.findFirst({
        where: { id: dto.productId, tenantId, deletedAt: null },
      });
      if (!prod) {
        throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found in this tenant.' });
      }
    }

    const created = await this.prisma.instagramCampaign.create({
      data: {
        tenantId,
        productId: dto.productId ?? null,
        creativeAssetId: dto.creativeAssetId ?? null,
        title: dto.title.trim(),
        caption: dto.caption.trim(),
        hashtagsJson: dto.hashtags as Prisma.InputJsonValue,
        briefText: dto.briefText?.trim(),
        checklistJson: DEFAULT_AD_SETUP_CHECKLIST as unknown as Prisma.InputJsonValue,
        utmCampaign: dto.utmCampaign?.trim() || slugify(dto.title),
      },
    });

    return {
      ...created,
      metaAutoPublishAvailable: this.isMetaAutoPublishAvailable(),
    };
  }

  async updateStatus(tenantId: string, id: string, dto: UpdateInstagramCampaignStatusDto) {
    const existing = await this.prisma.instagramCampaign.findFirst({ where: { id, tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'CAMPAIGN_NOT_FOUND', message: 'Instagram campaign not found.' });
    }
    return this.prisma.instagramCampaign.update({
      where: { id: existing.id },
      data: { status: dto.status },
    });
  }

  async remove(tenantId: string, id: string) {
    const existing = await this.prisma.instagramCampaign.findFirst({ where: { id, tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'CAMPAIGN_NOT_FOUND', message: 'Instagram campaign not found.' });
    }
    await this.prisma.instagramCampaign.delete({ where: { id: existing.id } });
    return { deleted: true };
  }
}
