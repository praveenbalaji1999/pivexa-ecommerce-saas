import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import * as QRCode from 'qrcode';
import { PrismaService } from '../../database/prisma.service';
import { BatchPrintQrLabelsDto, GenerateProductQrDto, QrLabelFormat } from './dto/qr.dto';

const LABEL_DIMENSIONS_MM: Record<QrLabelFormat, { w: number; h: number; label: string; printerType: string }> = {
  SMALL_38X25: { w: 38, h: 25, label: 'Small Thermal Sticker (38 × 25 mm)', printerType: 'Thermal Roll / Barcode Sticker' },
  MEDIUM_50X25: { w: 50, h: 25, label: 'Medium Retail Sticker (50 × 25 mm)', printerType: 'Thermal Roll / Jewellery & Apparel Tag' },
  LARGE_75X50: { w: 75, h: 50, label: 'Large Hang-Tag / Box Label (75 × 50 mm)', printerType: 'Boutique Hang-Tag / Shipping & Box Sticker' },
  A4_SHEET: { w: 210, h: 297, label: 'A4 Printable Sticker Sheet (210 × 297 mm)', printerType: 'Standard Home / Office A4 Printer (21-up 3×7 Grid)' },
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
};

const ACTIVE_STORE_STATUSES = new Set(['TRIAL', 'ACTIVE', 'GRACE_PERIOD']);

interface PreparedLabelCard {
  storeName: string;
  primaryColor: string;
  secondaryColor: string;
  supportPhone: string;
  categoryName: string | null;
  productName: string;
  sku: string;
  barcode: string | null;
  variantParts: string[];
  formattedFinalPrice: string;
  formattedMrp: string | null;
  savingsPct: number;
  taxRate: number;
  token: string;
  scanUrl: string;
  svg: string;
}

@Injectable()
export class QrService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async listTenantQrCodes(tenantId: string) {
    const [tenant, rows] = await Promise.all([
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          slug: true,
          domains: { where: { isPrimary: true, verifiedAt: { not: null } }, select: { domain: true }, take: 1 },
        },
      }),
      this.prisma.productQrCode.findMany({
        where: { tenantId },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              sku: true,
              barcode: true,
              sellingPrice: true,
              discountPrice: true,
              category: { select: { name: true } },
            },
          },
          variant: {
            select: {
              id: true,
              sku: true,
              size: true,
              colour: true,
              material: true,
              sellingPrice: true,
              discountPrice: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const slug = tenant?.slug || 'store';
    const primaryDomain = tenant?.domains?.[0]?.domain;

    return rows.map((row) => ({
      ...row,
      scanUrl: this.buildScanUrl(slug, row.qrCodeToken, primaryDomain),
    }));
  }

  async generateForProduct(tenantId: string, tenantSlug: string, dto: GenerateProductQrDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, tenantId, deletedAt: null },
    });
    if (!product) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Product does not belong to this tenant.',
      });
    }

    if (dto.variantId) {
      const variant = await this.prisma.productVariant.findFirst({
        where: { id: dto.variantId, tenantId, productId: product.id },
      });
      if (!variant) {
        throw new NotFoundException({
          code: 'VARIANT_NOT_FOUND',
          message: 'Product variant does not belong to this product.',
        });
      }
    }

    const token = `pvxqr_${tenantSlug}_${crypto.randomBytes(8).toString('hex')}`;
    const labelFormat = dto.labelFormat ?? 'MEDIUM_50X25';

    const [tenantDomain, qr] = await Promise.all([
      this.prisma.tenantDomain.findFirst({
        where: { tenantId, isPrimary: true, verifiedAt: { not: null } },
        select: { domain: true },
      }),
      this.prisma.productQrCode.create({
        data: {
          tenantId,
          productId: product.id,
          variantId: dto.variantId ?? null,
          qrCodeToken: token,
          labelFormat,
        },
        include: {
          product: { select: { id: true, name: true, slug: true, sku: true, sellingPrice: true, discountPrice: true } },
          variant: { select: { id: true, sku: true, size: true, colour: true, material: true, sellingPrice: true, discountPrice: true } },
        },
      }),
    ]);

    const scanUrl = this.buildScanUrl(tenantSlug, token, tenantDomain?.domain);
    const svgMarkup = await this.renderScannableQrSvg(scanUrl);

    return {
      ...qr,
      scanUrl,
      svgMarkup,
    };
  }

  async deleteQrCode(tenantId: string, qrId: string) {
    const existing = await this.prisma.productQrCode.findFirst({
      where: { id: qrId, tenantId },
      select: { id: true, qrCodeToken: true },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'QR_NOT_FOUND', message: 'QR code not found for this tenant.' });
    }
    await this.prisma.productQrCode.delete({ where: { id: existing.id } });
    return { deleted: true, id: existing.id, qrCodeToken: existing.qrCodeToken };
  }

  async getPrintableLabel(
    tenantId: string,
    tenantSlug: string,
    qrId: string,
    formatOverride?: QrLabelFormat,
    copiesOverride?: number,
  ) {
    const qr = await this.prisma.productQrCode.findFirst({
      where: { id: qrId, tenantId },
      include: this.labelInclude(),
    });
    if (!qr) {
      throw new NotFoundException({ code: 'QR_NOT_FOUND', message: 'QR code not found for this tenant.' });
    }

    const format = (formatOverride || qr.labelFormat || 'MEDIUM_50X25') as QrLabelFormat;
    const dims = LABEL_DIMENSIONS_MM[format] || LABEL_DIMENSIONS_MM.MEDIUM_50X25;
    const defaultCopies = format === 'A4_SHEET' ? 21 : 1;
    const copies = Math.min(Math.max(copiesOverride ?? defaultCopies, 1), 42);

    const prepared = await this.prepareLabelCard(qr, tenantSlug);
    const pngDataUrl = await this.renderScannableQrPng(prepared.card.scanUrl);
    const cards = Array.from({ length: copies }, () => prepared.card);

    const printableHtml = this.buildPrintableDocument({
      format,
      dims,
      cards,
      documentTitle: `Printable QR Label — ${prepared.card.productName} (${prepared.card.sku})`,
      primaryColor: prepared.card.primaryColor,
      secondaryColor: prepared.card.secondaryColor,
      singleDownload: {
        svg: prepared.card.svg,
        pngDataUrl,
        scanUrl: prepared.card.scanUrl,
        safeFileSlug: prepared.card.sku.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'product-qr',
        summaryHtml: `<strong>${this.escapeXml(prepared.card.storeName)}</strong> · ${this.escapeXml(prepared.card.productName)}<br/>${this.escapeXml(prepared.card.formattedFinalPrice)}${prepared.card.formattedMrp ? ` (MRP ${this.escapeXml(prepared.card.formattedMrp)})` : ''} · SKU <code>${this.escapeXml(prepared.card.sku)}</code>${prepared.card.variantParts.length ? `<br/>${this.escapeXml(prepared.card.variantParts.join(' · '))}` : ''}`,
      },
    });

    return {
      id: qr.id,
      qrCodeToken: qr.qrCodeToken,
      labelFormat: format,
      dimensionsMm: { w: dims.w, h: dims.h },
      labelMeta: {
        title: dims.label,
        printerType: dims.printerType,
        copies,
      },
      labelDetails: prepared.details,
      scanUrl: prepared.card.scanUrl,
      svgMarkup: prepared.card.svg,
      pngDataUrl,
      printableHtml,
    };
  }

  async getBatchPrintableLabels(tenantId: string, tenantSlug: string, dto: BatchPrintQrLabelsDto) {
    const requestedIds = Array.from(new Set(dto.items.map((i) => i.qrId)));
    const rows = await this.prisma.productQrCode.findMany({
      where: { tenantId, id: { in: requestedIds } },
      include: this.labelInclude(),
    });

    if (rows.length === 0) {
      throw new NotFoundException({ code: 'QR_NOT_FOUND', message: 'No matching QR codes found for this tenant.' });
    }

    const rowMap = new Map(rows.map((r) => [r.id, r]));
    const format: QrLabelFormat = dto.format || 'A4_SHEET';
    const dims = LABEL_DIMENSIONS_MM[format] || LABEL_DIMENSIONS_MM.A4_SHEET;

    const preparedCache = new Map<string, PreparedLabelCard>();
    const cards: PreparedLabelCard[] = [];

    for (const item of dto.items) {
      const row = rowMap.get(item.qrId);
      if (!row) continue;
      let card = preparedCache.get(row.id);
      if (!card) {
        const prepared = await this.prepareLabelCard(row, tenantSlug);
        card = prepared.card;
        preparedCache.set(row.id, card);
      }
      const copies = Math.min(Math.max(item.copies ?? 1, 1), 42);
      for (let c = 0; c < copies; c += 1) {
        if (cards.length >= 84) break;
        cards.push(card);
      }
    }

    if (cards.length === 0) {
      throw new BadRequestException({ code: 'EMPTY_BATCH', message: 'Select at least one valid QR code to print.' });
    }

    const first = cards[0];
    const uniqueSkus = Array.from(new Set(cards.map((c) => c.sku)));
    const printableHtml = this.buildPrintableDocument({
      format,
      dims,
      cards,
      documentTitle: `Batch QR Print Sheet (${cards.length} Labels · ${uniqueSkus.length} Products)`,
      primaryColor: first.primaryColor,
      secondaryColor: first.secondaryColor,
      batchSummary: {
        storeName: first.storeName,
        productCount: uniqueSkus.length,
        skusPreview: uniqueSkus.slice(0, 6).join(', ') + (uniqueSkus.length > 6 ? ` +${uniqueSkus.length - 6} more` : ''),
      },
    });

    return {
      labelFormat: format,
      dimensionsMm: { w: dims.w, h: dims.h },
      labelMeta: {
        title: dims.label,
        printerType: dims.printerType,
        copies: cards.length,
        distinctProducts: uniqueSkus.length,
      },
      totalLabels: cards.length,
      printableHtml,
    };
  }

  /**
   * Public QR scan lookup: resolves strictly to the owning tenant's product
   * and returns full verified product, branding, variant, and live inventory details.
   */
  async resolveScan(token: string, expectedTenantId?: string) {
    const qr = await this.prisma.productQrCode.findUnique({
      where: { qrCodeToken: token.trim() },
      include: {
        tenant: {
          select: {
            id: true,
            slug: true,
            businessName: true,
            status: true,
            phone: true,
            email: true,
            storeSetting: {
              select: {
                storeName: true,
                tagline: true,
                primaryColor: true,
                secondaryColor: true,
                currency: true,
                supportEmail: true,
                supportPhone: true,
              },
            },
          },
        },
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            sku: true,
            barcode: true,
            description: true,
            sellingPrice: true,
            discountPrice: true,
            taxRate: true,
            status: true,
            deletedAt: true,
            category: { select: { id: true, name: true, slug: true } },
            images: {
              include: { fileAsset: { select: { id: true, storageKey: true, mimeType: true } } },
              orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
            },
            variants: {
              where: { isActive: true },
              select: {
                id: true,
                sku: true,
                barcode: true,
                size: true,
                colour: true,
                material: true,
                sellingPrice: true,
                discountPrice: true,
              },
            },
            inventoryBalances: {
              select: { variantId: true, onHandQty: true, reservedQty: true },
            },
          },
        },
        variant: {
          select: {
            id: true,
            sku: true,
            barcode: true,
            size: true,
            colour: true,
            material: true,
            sellingPrice: true,
            discountPrice: true,
          },
        },
      },
    });

    if (!qr || qr.product.deletedAt) {
      throw new NotFoundException({ code: 'QR_INVALID', message: 'QR code is invalid or product no longer exists.' });
    }

    if (expectedTenantId && qr.tenantId !== expectedTenantId) {
      throw new ForbiddenException({
        code: 'QR_TENANT_MISMATCH',
        message: 'This QR code does not belong to the current store.',
      });
    }

    if (!ACTIVE_STORE_STATUSES.has(qr.tenant.status)) {
      throw new ForbiddenException({
        code: 'TENANT_STORE_UNAVAILABLE',
        message: 'The store associated with this QR code is currently unavailable.',
      });
    }

    const scannedAt = new Date();
    await this.prisma.productQrCode.update({
      where: { id: qr.id },
      data: { scanCount: { increment: 1 }, lastScannedAt: scannedAt },
    });

    const balances = qr.product.inventoryBalances || [];
    const stockForVariant = (variantId: string | null) => {
      if (variantId) {
        const row = balances.find((b) => b.variantId === variantId);
        return row ? Math.max(0, row.onHandQty - row.reservedQty) : 0;
      }
      return balances.reduce((sum, b) => sum + Math.max(0, b.onHandQty - b.reservedQty), 0);
    };

    const productAvailableStock = stockForVariant(null);
    const variantsWithStock = (qr.product.variants || []).map((v) => ({
      ...v,
      availableStock: stockForVariant(v.id),
    }));

    const scannedVariant = qr.variant
      ? {
          ...qr.variant,
          availableStock: stockForVariant(qr.variant.id),
        }
      : null;

    return {
      verified: true,
      qrCodeToken: qr.qrCodeToken,
      labelFormat: qr.labelFormat,
      scanCount: qr.scanCount + 1,
      lastScannedAt: scannedAt.toISOString(),
      tenant: {
        slug: qr.tenant.slug,
        businessName: qr.tenant.businessName,
        storeName: qr.tenant.storeSetting?.storeName || qr.tenant.businessName,
        tagline: qr.tenant.storeSetting?.tagline || null,
        primaryColor: qr.tenant.storeSetting?.primaryColor || '#0F172A',
        secondaryColor: qr.tenant.storeSetting?.secondaryColor || '#2563EB',
        currency: qr.tenant.storeSetting?.currency || 'INR',
        supportEmail: qr.tenant.storeSetting?.supportEmail || qr.tenant.email,
        supportPhone: qr.tenant.storeSetting?.supportPhone || qr.tenant.phone,
      },
      product: {
        id: qr.product.id,
        name: qr.product.name,
        slug: qr.product.slug,
        sku: qr.product.sku,
        barcode: qr.product.barcode,
        description: qr.product.description,
        sellingPrice: qr.product.sellingPrice,
        discountPrice: qr.product.discountPrice,
        taxRate: qr.product.taxRate,
        status: qr.product.status,
        category: qr.product.category,
        images: qr.product.images,
        availableStock: productAvailableStock,
        outOfStock: productAvailableStock <= 0,
        variants: variantsWithStock,
      },
      variant: scannedVariant,
    };
  }

  private labelInclude() {
    return {
      tenant: {
        select: {
          businessName: true,
          slug: true,
          phone: true,
          storeSetting: {
            select: {
              storeName: true,
              tagline: true,
              primaryColor: true,
              secondaryColor: true,
              currency: true,
              supportPhone: true,
            },
          },
          domains: {
            where: { isPrimary: true, verifiedAt: { not: null } },
            select: { domain: true },
            take: 1,
          },
        },
      },
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          sku: true,
          barcode: true,
          sellingPrice: true,
          discountPrice: true,
          taxRate: true,
          category: { select: { name: true } },
        },
      },
      variant: {
        select: {
          id: true,
          sku: true,
          barcode: true,
          size: true,
          colour: true,
          material: true,
          sellingPrice: true,
          discountPrice: true,
        },
      },
    } as const;
  }

  private async prepareLabelCard(qr: any, tenantSlug: string) {
    const primaryDomain = qr.tenant.domains?.[0]?.domain;
    const scanUrl = this.buildScanUrl(tenantSlug, qr.qrCodeToken, primaryDomain);
    const svg = await this.renderScannableQrSvg(scanUrl);

    const storeName = qr.tenant.storeSetting?.storeName || qr.tenant.businessName;
    const primaryColor = this.sanitizeColor(qr.tenant.storeSetting?.primaryColor, '#0F172A');
    const secondaryColor = this.sanitizeColor(qr.tenant.storeSetting?.secondaryColor, '#2563EB');
    const currency = (qr.tenant.storeSetting?.currency || 'INR').toUpperCase();
    const supportPhone = qr.tenant.storeSetting?.supportPhone || qr.tenant.phone || '';

    const sku = qr.variant?.sku || qr.product.sku;
    const barcode = qr.variant?.barcode || qr.product.barcode || null;
    const mrp = Number(qr.variant?.sellingPrice ?? qr.product.sellingPrice ?? 0);
    const rawDiscount = qr.variant?.discountPrice ?? qr.product.discountPrice;
    const discountPrice = rawDiscount !== null && rawDiscount !== undefined ? Number(rawDiscount) : null;
    const hasDiscount = discountPrice !== null && discountPrice > 0 && discountPrice < mrp;
    const finalPrice = hasDiscount ? discountPrice : mrp;
    const savingsPct = hasDiscount && mrp > 0 ? Math.round(((mrp - finalPrice) / mrp) * 100) : 0;

    const variantParts = [
      qr.variant?.size ? `Size: ${qr.variant.size}` : null,
      qr.variant?.colour ? `Color: ${qr.variant.colour}` : null,
      qr.variant?.material ? qr.variant.material : null,
    ].filter((v): v is string => Boolean(v));

    const card: PreparedLabelCard = {
      storeName,
      primaryColor,
      secondaryColor,
      supportPhone,
      categoryName: qr.product.category?.name || null,
      productName: qr.product.name,
      sku,
      barcode,
      variantParts,
      formattedFinalPrice: this.formatMoney(finalPrice, currency),
      formattedMrp: hasDiscount ? this.formatMoney(mrp, currency) : null,
      savingsPct,
      taxRate: Number(qr.product.taxRate ?? 0),
      token: qr.qrCodeToken,
      scanUrl,
      svg,
    };

    const details = {
      storeName,
      productName: qr.product.name,
      category: qr.product.category?.name || null,
      sku,
      barcode,
      variant: variantParts.join(' · ') || null,
      currency,
      mrp,
      sellingPrice: finalPrice,
      discountPercent: savingsPct,
    };

    return { card, details };
  }

  private buildScanUrl(tenantSlug: string, token: string, primaryDomain?: string): string {
    const nodeEnv = this.configService.get<string>('nodeEnv', 'development');
    const baseDomain = this.configService.get<string>('platformBaseDomain', 'pivexa.local');
    const storefrontBaseUrl = this.configService.get<string>('storefrontBaseUrl', 'http://localhost:4202').replace(/\/$/, '');

    const isLocalDomain = baseDomain.endsWith('.local') || baseDomain === 'localhost';
    if (nodeEnv !== 'production' && isLocalDomain) {
      return `${storefrontBaseUrl}/qr/${encodeURIComponent(token)}?store=${encodeURIComponent(tenantSlug)}`;
    }

    const host = primaryDomain && !primaryDomain.endsWith('.local') ? primaryDomain : `${tenantSlug}.${baseDomain}`;
    return `https://${host}/qr/${encodeURIComponent(token)}`;
  }

  private async renderScannableQrSvg(payload: string): Promise<string> {
    const svg = await QRCode.toString(payload, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 1,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
    return svg.replace('<svg ', '<svg class="qr-svg" role="img" aria-label="Scannable Product QR Code" ');
  }

  private async renderScannableQrPng(payload: string): Promise<string> {
    return QRCode.toDataURL(payload, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 600,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  }

  private renderCardHtml(format: QrLabelFormat, card: PreparedLabelCard): string {
    const eStore = this.escapeXml(card.storeName);
    const eProduct = this.escapeXml(card.productName);
    const eSku = this.escapeXml(card.sku);
    const eBarcode = card.barcode ? this.escapeXml(card.barcode) : '';
    const eCategory = card.categoryName ? this.escapeXml(card.categoryName) : '';
    const eVariant = this.escapeXml(card.variantParts.join(' · '));
    const ePhone = this.escapeXml(card.supportPhone);
    const ePrice = this.escapeXml(card.formattedFinalPrice);
    const eMrp = card.formattedMrp ? this.escapeXml(card.formattedMrp) : '';
    const eTokenShort = this.escapeXml(card.token.slice(-10).toUpperCase());
    const taxNote = card.taxRate > 0 ? `Incl. ${card.taxRate}% GST` : 'Incl. of all taxes';

    if (format === 'SMALL_38X25') {
      return `<article class="label-card small">
        <div class="qr-box">${card.svg}</div>
        <div class="info">
          <div class="brand-mini">${eStore}</div>
          <div class="prod-name">${eProduct}</div>
          ${eVariant ? `<div class="variant-mini">${eVariant}</div>` : ''}
          <div class="price-row">
            <span class="price-now">${ePrice}</span>
            ${eMrp ? `<span class="price-mrp">${eMrp}</span>` : ''}
          </div>
          <div class="sku-mini">SKU: ${eSku}</div>
        </div>
      </article>`;
    }

    if (format === 'LARGE_75X50') {
      return `<article class="label-card large">
        <header class="tag-header">
          <span class="brand-title">${eStore}</span>
          ${eCategory ? `<span class="cat-pill">${eCategory}</span>` : `<span class="cat-pill">AUTHENTIC TAG</span>`}
        </header>
        <div class="tag-body">
          <div class="qr-col">
            <div class="qr-frame">${card.svg}</div>
            <div class="scan-cta">SCAN TO VIEW &amp; BUY</div>
          </div>
          <div class="details-col">
            <div class="prod-name">${eProduct}</div>
            ${
              card.variantParts.length > 0
                ? `<div class="chips">${card.variantParts.map((p) => `<span class="chip">${this.escapeXml(p)}</span>`).join('')}</div>`
                : ''
            }
            <div class="price-block">
              <div class="price-main">
                <span class="price-now">${ePrice}</span>
                ${eMrp ? `<span class="price-mrp">${eMrp}</span>` : ''}
                ${card.savingsPct > 0 ? `<span class="off-badge">${card.savingsPct}% OFF</span>` : ''}
              </div>
              <div class="tax-note">${taxNote}</div>
            </div>
            <div class="meta-grid">
              <div><strong>SKU:</strong> ${eSku}</div>
              ${eBarcode ? `<div><strong>BARCODE:</strong> ${eBarcode}</div>` : ''}
            </div>
          </div>
        </div>
        <footer class="tag-footer">
          <span>ID #${eTokenShort}</span>
          <span>${ePhone ? `Support: ${ePhone}` : 'Verified Store Product'}</span>
        </footer>
      </article>`;
    }

    return `<article class="label-card medium">
      <div class="accent-bar"></div>
      <div class="qr-box">${card.svg}</div>
      <div class="info">
        <div class="top-row">
          <span class="brand-name">${eStore}</span>
          ${card.savingsPct > 0 ? `<span class="off-mini">-${card.savingsPct}%</span>` : ''}
        </div>
        <div class="prod-name">${eProduct}</div>
        ${eVariant ? `<div class="variant-line">${eVariant}</div>` : ''}
        <div class="price-row">
          <span class="price-now">${ePrice}</span>
          ${eMrp ? `<span class="price-mrp">${eMrp}</span>` : ''}
          <span class="tax-mini">${taxNote}</span>
        </div>
        <div class="bottom-row">
          <span class="sku-text">SKU: ${eSku}</span>
          <span class="scan-hint">Scan QR</span>
        </div>
      </div>
    </article>`;
  }

  private buildPrintableDocument(params: {
    format: QrLabelFormat;
    dims: { w: number; h: number; label: string; printerType: string };
    cards: PreparedLabelCard[];
    documentTitle: string;
    primaryColor: string;
    secondaryColor: string;
    singleDownload?: {
      svg: string;
      pngDataUrl: string;
      scanUrl: string;
      safeFileSlug: string;
      summaryHtml: string;
    };
    batchSummary?: {
      storeName: string;
      productCount: number;
      skusPreview: string;
    };
  }): string {
    const { format, dims, cards, documentTitle, primaryColor, secondaryColor, singleDownload, batchSummary } = params;
    const cardsMarkup = cards.map((card) => this.renderCardHtml(format, card)).join('\n');
    const copies = cards.length;

    const pageSizeCss =
      format === 'A4_SHEET'
        ? '@page { size: A4 portrait; margin: 8mm; }'
        : `@page { size: ${dims.w}mm ${dims.h}mm; margin: 0; }`;

    const svgDataUri = singleDownload
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(singleDownload.svg)}`
      : '';

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${this.escapeXml(documentTitle)}</title>
  <style>
    :root {
      --brand: ${primaryColor};
      --accent: ${secondaryColor};
      --ink: #0f172a;
      --muted: #475569;
      --border: #cbd5e1;
      --bg-page: #f1f5f9;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      color: var(--ink);
      background: var(--bg-page);
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: #0f172a;
      color: #f8fafc;
      padding: 12px 20px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.25);
    }
    .toolbar-left { display: flex; flex-direction: column; gap: 2px; }
    .toolbar-title { font-size: 15px; font-weight: 700; letter-spacing: 0.01em; }
    .toolbar-sub { font-size: 12px; color: #94a3b8; }
    .toolbar-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .btn {
      appearance: none;
      border: 1px solid rgba(255,255,255,0.2);
      background: rgba(255,255,255,0.08);
      color: #fff;
      font-size: 13px;
      font-weight: 600;
      padding: 8px 14px;
      border-radius: 8px;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn:hover { background: rgba(255,255,255,0.16); }
    .btn-primary { background: #2563eb; border-color: #2563eb; }
    .btn-primary:hover { background: #1d4ed8; }

    .scan-summary {
      max-width: 960px;
      margin: 18px auto 0;
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 18px;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 12px;
      font-size: 12.5px;
    }
    .scan-summary h4 {
      margin: 0 0 4px;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
    }
    .scan-summary p { margin: 0; color: #0f172a; line-height: 1.45; }
    .scan-url { word-break: break-all; font-family: Consolas, monospace; font-size: 11.5px; color: #2563eb; }

    .preview-stage {
      display: flex;
      justify-content: center;
      align-items: flex-start;
      padding: 24px 16px 48px;
      min-height: calc(100vh - 180px);
    }

    .print-container.single-roll {
      display: flex;
      flex-direction: column;
      gap: 10mm;
      align-items: center;
    }
    .print-container.a4-sheet {
      width: 194mm;
      background: #ffffff;
      padding: 4mm;
      border-radius: 8px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.12);
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 3mm;
    }

    .label-card {
      background: #ffffff;
      border: 0.3mm dashed #94a3b8;
      border-radius: 1.6mm;
      overflow: hidden;
      break-inside: avoid;
      page-break-inside: avoid;
      box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08);
    }
    .qr-svg {
      display: block;
      width: 100%;
      height: 100%;
      shape-rendering: crispEdges;
    }

    .label-card.small {
      width: 38mm;
      height: 25mm;
      padding: 1.4mm;
      display: flex;
      align-items: center;
      gap: 1.6mm;
    }
    .label-card.small .qr-box { width: 17.5mm; height: 17.5mm; flex: 0 0 17.5mm; border: 0.2mm solid #e2e8f0; border-radius: 1mm; padding: 0.4mm; }
    .label-card.small .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.5mm; }
    .label-card.small .brand-mini { font-size: 5.5pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: var(--brand); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .label-card.small .prod-name { font-size: 6.5pt; font-weight: 700; line-height: 1.15; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .label-card.small .variant-mini { font-size: 5.2pt; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .label-card.small .price-row { display: flex; align-items: baseline; gap: 1mm; }
    .label-card.small .price-now { font-size: 8pt; font-weight: 800; color: var(--ink); }
    .label-card.small .price-mrp { font-size: 5.5pt; color: #94a3b8; text-decoration: line-through; }
    .label-card.small .sku-mini { font-size: 5pt; font-family: Consolas, monospace; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .label-card.medium {
      width: 50mm;
      height: 25mm;
      position: relative;
      padding: 1.6mm 2mm 1.6mm 2.8mm;
      display: flex;
      align-items: center;
      gap: 2mm;
    }
    .print-container.a4-sheet .label-card.medium {
      width: 100%;
      height: 36mm;
      padding: 2.5mm 3mm 2.5mm 3.8mm;
      gap: 2.8mm;
      box-shadow: none;
    }
    .label-card.medium .accent-bar {
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 1.3mm;
      background: var(--brand);
    }
    .label-card.medium .qr-box {
      width: 19.5mm;
      height: 19.5mm;
      flex: 0 0 19.5mm;
      border: 0.25mm solid #e2e8f0;
      border-radius: 1mm;
      padding: 0.5mm;
      background: #fff;
    }
    .print-container.a4-sheet .label-card.medium .qr-box {
      width: 24mm;
      height: 24mm;
      flex: 0 0 24mm;
    }
    .label-card.medium .info { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: space-between; height: 100%; }
    .label-card.medium .top-row { display: flex; align-items: center; justify-content: space-between; gap: 1mm; }
    .label-card.medium .brand-name { font-size: 6pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--brand); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .label-card.medium .off-mini { font-size: 5.5pt; font-weight: 800; background: #fee2e2; color: #b91c1c; padding: 0.3mm 1mm; border-radius: 0.8mm; flex-shrink: 0; }
    .label-card.medium .prod-name { font-size: 7.2pt; font-weight: 700; line-height: 1.15; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .print-container.a4-sheet .label-card.medium .prod-name { font-size: 8.5pt; }
    .label-card.medium .variant-line { font-size: 5.8pt; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .label-card.medium .price-row { display: flex; align-items: baseline; flex-wrap: wrap; gap: 1.2mm; }
    .label-card.medium .price-now { font-size: 9pt; font-weight: 800; color: var(--ink); }
    .print-container.a4-sheet .label-card.medium .price-now { font-size: 10.5pt; }
    .label-card.medium .price-mrp { font-size: 6pt; color: #94a3b8; text-decoration: line-through; }
    .label-card.medium .tax-mini { font-size: 4.8pt; color: #64748b; }
    .label-card.medium .bottom-row { display: flex; justify-content: space-between; align-items: center; border-top: 0.2mm solid #e2e8f0; padding-top: 0.6mm; }
    .label-card.medium .sku-text { font-size: 5.2pt; font-family: Consolas, monospace; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .label-card.medium .scan-hint { font-size: 5pt; font-weight: 700; color: var(--accent); text-transform: uppercase; letter-spacing: 0.04em; }

    .label-card.large {
      width: 75mm;
      height: 50mm;
      display: flex;
      flex-direction: column;
      border: 0.35mm solid #cbd5e1;
      border-radius: 2mm;
    }
    .label-card.large .tag-header {
      background: var(--brand);
      color: #ffffff;
      padding: 1.8mm 3mm;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 2mm;
    }
    .label-card.large .brand-title { font-size: 8.5pt; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .label-card.large .cat-pill { font-size: 5.8pt; font-weight: 700; background: rgba(255,255,255,0.18); padding: 0.5mm 1.6mm; border-radius: 99px; letter-spacing: 0.04em; text-transform: uppercase; flex-shrink: 0; }
    .label-card.large .tag-body {
      flex: 1;
      padding: 2.5mm 3mm;
      display: flex;
      gap: 3mm;
      align-items: center;
    }
    .label-card.large .qr-col { width: 27mm; flex: 0 0 27mm; display: flex; flex-direction: column; align-items: center; gap: 1mm; }
    .label-card.large .qr-frame { width: 26mm; height: 26mm; border: 0.3mm solid #e2e8f0; border-radius: 1.2mm; padding: 0.8mm; background: #fff; }
    .label-card.large .scan-cta { font-size: 5.2pt; font-weight: 800; letter-spacing: 0.04em; color: var(--brand); text-align: center; }
    .label-card.large .details-col { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1.4mm; }
    .label-card.large .prod-name { font-size: 9.5pt; font-weight: 800; line-height: 1.2; color: var(--ink); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .label-card.large .chips { display: flex; flex-wrap: wrap; gap: 1mm; }
    .label-card.large .chip { font-size: 6pt; font-weight: 600; background: #f1f5f9; border: 0.2mm solid #cbd5e1; padding: 0.4mm 1.4mm; border-radius: 0.9mm; color: #334155; }
    .label-card.large .price-block { margin-top: 0.5mm; }
    .label-card.large .price-main { display: flex; align-items: baseline; flex-wrap: wrap; gap: 1.5mm; }
    .label-card.large .price-now { font-size: 13pt; font-weight: 900; color: var(--ink); }
    .label-card.large .price-mrp { font-size: 7.5pt; color: #94a3b8; text-decoration: line-through; }
    .label-card.large .off-badge { font-size: 6pt; font-weight: 800; background: #dcfce7; color: #166534; padding: 0.4mm 1.4mm; border-radius: 0.8mm; }
    .label-card.large .tax-note { font-size: 5.8pt; color: var(--muted); }
    .label-card.large .meta-grid { font-size: 6pt; font-family: Consolas, monospace; color: #334155; display: flex; flex-direction: column; gap: 0.4mm; }
    .label-card.large .tag-footer {
      border-top: 0.25mm solid #e2e8f0;
      background: #f8fafc;
      padding: 1.1mm 3mm;
      display: flex;
      justify-content: space-between;
      font-size: 5.8pt;
      color: #475569;
      font-weight: 600;
    }

    ${pageSizeCss}
    @media print {
      html, body { background: #ffffff !important; }
      .no-print { display: none !important; }
      .preview-stage { padding: 0 !important; min-height: auto !important; display: block !important; }
      .print-container.single-roll { gap: 0 !important; display: block !important; }
      .print-container.single-roll .label-card {
        box-shadow: none !important;
        border: none !important;
        border-radius: 0 !important;
        page-break-after: always;
        break-after: page;
      }
      .print-container.single-roll .label-card:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      .print-container.a4-sheet {
        width: 100% !important;
        padding: 0 !important;
        box-shadow: none !important;
        border-radius: 0 !important;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <div class="toolbar-left">
      <div class="toolbar-title">Printable QR Label Studio · ${this.escapeXml(dims.label)}</div>
      <div class="toolbar-sub">${this.escapeXml(dims.printerType)} · ${copies} ${copies === 1 ? 'label' : 'labels'} ready to print</div>
    </div>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-primary" onclick="window.print()">Print / Save PDF</button>
      ${
        singleDownload
          ? `<a class="btn" href="${singleDownload.pngDataUrl}" download="${singleDownload.safeFileSlug}-qr.png">Download PNG</a>
             <a class="btn" href="${svgDataUri}" download="${singleDownload.safeFileSlug}-qr.svg">Download SVG</a>
             <a class="btn" href="${this.escapeXml(singleDownload.scanUrl)}" target="_blank" rel="noopener">Preview Scan Page</a>
             <button type="button" class="btn" onclick="copyScanUrl()">Copy Scan Link</button>`
          : ''
      }
    </div>
  </div>

  <section class="scan-summary no-print">
    ${
      singleDownload
        ? `<div>
            <h4>Printed on Physical Tag</h4>
            <p>${singleDownload.summaryHtml}</p>
          </div>
          <div>
            <h4>Details Shown When Customer Scans</h4>
            <p>Verified store badge, product photo, live stock status, MRP &amp; offer price, size/color variants, description, tax info &amp; instant Add-to-Bag checkout.</p>
          </div>
          <div>
            <h4>Encoded QR Scan URL</h4>
            <p class="scan-url" id="scan-url-text">${this.escapeXml(singleDownload.scanUrl)}</p>
          </div>`
        : `<div>
            <h4>Multi-Product Batch Sheet</h4>
            <p><strong>${this.escapeXml(batchSummary?.storeName || '')}</strong> · ${copies} labels across ${batchSummary?.productCount || 1} products/variants.</p>
          </div>
          <div>
            <h4>Included SKUs</h4>
            <p><code>${this.escapeXml(batchSummary?.skusPreview || '')}</code></p>
          </div>
          <div>
            <h4>Printing Tip</h4>
            <p>In your print dialog, set <strong>Scale = 100%</strong> and enable <strong>Background Graphics</strong> for crisp store brand colors.</p>
          </div>`
    }
  </section>

  <main class="preview-stage">
    <div class="print-container ${format === 'A4_SHEET' ? 'a4-sheet' : 'single-roll'}">
      ${cardsMarkup}
    </div>
  </main>

  <script>
    function copyScanUrl() {
      var el = document.getElementById('scan-url-text');
      if (el && navigator.clipboard) {
        navigator.clipboard.writeText(el.textContent).then(function () {
          alert('Scan URL copied to clipboard!');
        });
      }
    }
  </script>
</body>
</html>`;
  }

  private formatMoney(amount: number, currency: string): string {
    const sym = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
    const formatted = Number.isInteger(amount)
      ? amount.toLocaleString('en-IN')
      : amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${sym}${formatted}`;
  }

  private sanitizeColor(color: string | null | undefined, fallback: string): string {
    if (!color) return fallback;
    return /^#[0-9a-fA-F]{3,8}$/.test(color.trim()) ? color.trim() : fallback;
  }

  private escapeXml(input: string): string {
    return input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
