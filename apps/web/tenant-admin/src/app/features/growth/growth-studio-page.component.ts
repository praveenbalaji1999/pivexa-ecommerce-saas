import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { PivexaModalService } from '../../shared/components/pivexa-modal.service';
import {
  preOpenPrintWindow,
  printHtmlDirectly,
  renderIntoPrintWindow,
} from '../../shared/utils/print.util';

@Component({
  selector: 'pvx-ta-growth-studio',
  standalone: true,
  imports: [
    CurrencyPipe,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  template: `
    <div class="head">
      <h1>QR Codes, AI Visualisation &amp; Instagram Studio</h1>
      <p>Value-add store growth tools governed by your active PIVEXA subscription plan.</p>
    </div>

    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }

    <mat-card class="panel">
      <div class="panel-head">
        <div>
          <h2>Product QR Label Generator &amp; Print Studio</h2>
          <p class="sub">Generate real ISO-standard scannable QR codes for thermal stickers, boutique hang-tags, or multi-product A4 sticker sheets.</p>
        </div>
      </div>

      <div class="info-grid">
        <div class="info-box">
          <strong>Printed on Physical Tag / Sticker</strong>
          <ul>
            <li>Store Brand Name &amp; Theme Accent Color</li>
            <li>ISO-Standard Scannable QR Code (camera-ready)</li>
            <li>Product Name, Category &amp; Size / Color Variant</li>
            <li>Offer Price, MRP Strikethrough, % OFF &amp; Tax Note</li>
            <li>SKU, Barcode &amp; Verification Tag ID</li>
          </ul>
        </div>
        <div class="info-box">
          <strong>Details Customers See When Scanning</strong>
          <ul>
            <li>Verified Store Badge &amp; Authenticity Check</li>
            <li>Product Photo, Full Description &amp; Category</li>
            <li>Live Price, Discount Savings &amp; Tax Breakdown</li>
            <li>Real-Time Stock Availability (In Stock / Low / Out)</li>
            <li>Variant Selector + One-Tap Add to Bag &amp; Checkout</li>
          </ul>
        </div>
      </div>

      <div class="row">
        <mat-form-field appearance="outline" class="grow">
          <mat-label>Select Product</mat-label>
          <mat-select [(ngModel)]="selectedProductId" (ngModelChange)="onProductChanged()">
            @for (p of products(); track p.id) {
              <mat-option [value]="p.id">{{ p.name }} ({{ p.sku }})</mat-option>
            }
          </mat-select>
        </mat-form-field>

        @if (selectedProductVariants().length > 0) {
          <mat-form-field appearance="outline" class="variant-field">
            <mat-label>Variant (Optional)</mat-label>
            <mat-select [(ngModel)]="selectedVariantId">
              <mat-option [value]="null">All / Base Product</mat-option>
              @for (v of selectedProductVariants(); track v.id) {
                <mat-option [value]="v.id">
                  {{ v.size || '' }} {{ v.colour || '' }} ({{ v.sku }})
                </mat-option>
              }
            </mat-select>
          </mat-form-field>
        }

        <mat-form-field appearance="outline" class="format-field">
          <mat-label>Printable Format</mat-label>
          <mat-select [(ngModel)]="labelFormat" (ngModelChange)="onFormatChanged()">
            <mat-option value="SMALL_38X25">Small Thermal Sticker (38×25 mm)</mat-option>
            <mat-option value="MEDIUM_50X25">Medium Retail Sticker (50×25 mm)</mat-option>
            <mat-option value="LARGE_75X50">Large Hang-Tag / Box (75×50 mm)</mat-option>
            <mat-option value="A4_SHEET">A4 Sticker Sheet (3×7 Grid)</mat-option>
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="copies-field">
          <mat-label>Copies</mat-label>
          <input matInput type="number" min="1" max="42" [(ngModel)]="printCopies" />
        </mat-form-field>

        <button mat-flat-button color="primary" (click)="generateQr()" [disabled]="!selectedProductId">
          Generate QR
        </button>
      </div>

      @if (previewLabel(); as lbl) {
        <div class="preview-panel">
          <div class="preview-left">
            <div class="qr-card-mock">
              <div class="qr-card-head">
                <span>{{ lbl.labelDetails?.storeName }}</span>
                @if (lbl.labelDetails?.category) {
                  <span class="pill">{{ lbl.labelDetails.category }}</span>
                }
              </div>
              <div class="qr-card-body">
                <div class="qr-svg-wrap" [innerHTML]="previewSvg()"></div>
                <div class="qr-card-meta">
                  <div class="title">{{ lbl.labelDetails?.productName }}</div>
                  @if (lbl.labelDetails?.variant) {
                    <div class="variant">{{ lbl.labelDetails.variant }}</div>
                  }
                  <div class="price">
                    <strong>{{ lbl.labelDetails?.sellingPrice | currency: (lbl.labelDetails?.currency || 'INR') : 'symbol' : '1.0-0' }}</strong>
                    @if (lbl.labelDetails?.discountPercent > 0) {
                      <span class="mrp">{{ lbl.labelDetails?.mrp | currency: (lbl.labelDetails?.currency || 'INR') : 'symbol' : '1.0-0' }}</span>
                      <span class="off">{{ lbl.labelDetails.discountPercent }}% OFF</span>
                    }
                  </div>
                  <div class="sku">SKU: {{ lbl.labelDetails?.sku }}</div>
                  @if (lbl.labelDetails?.barcode) {
                    <div class="sku">BARCODE: {{ lbl.labelDetails.barcode }}</div>
                  }
                </div>
              </div>
            </div>
          </div>

          <div class="preview-right">
            <h3>Ready to Print · {{ lbl.labelMeta?.title }}</h3>
            <p class="hint">{{ lbl.labelMeta?.printerType }} · {{ lbl.labelMeta?.copies }} {{ lbl.labelMeta?.copies === 1 ? 'label' : 'labels' }}</p>
            <p class="scan-link"><strong>Scan URL:</strong> <a [href]="lbl.scanUrl" target="_blank" rel="noopener">{{ lbl.scanUrl }}</a></p>
            <div class="preview-actions">
              <button mat-flat-button color="primary" (click)="directPrintHtml(lbl.printableHtml)">Print Now (Direct)</button>
              <button mat-stroked-button color="primary" (click)="openPrintableWindow(lbl)">Open Print Studio</button>
              <button mat-stroked-button (click)="downloadQrPng(lbl)">Download PNG</button>
              <button mat-stroked-button (click)="downloadQrSvg(lbl)">Download SVG</button>
              <a mat-stroked-button [href]="lbl.scanUrl" target="_blank" rel="noopener">Test Customer Scan View</a>
              <button mat-button (click)="previewLabel.set(null)">Close</button>
            </div>
          </div>
        </div>
      }

      @if (qrCodes().length > 0) {
        <div class="batch-bar">
          <label class="select-all">
            <input type="checkbox" [checked]="allSelected()" (change)="toggleSelectAll($event)" />
            <span>Select All ({{ selectedCount() }} selected)</span>
          </label>
          <div class="batch-actions">
            <button
              mat-flat-button
              color="primary"
              [disabled]="selectedCount() === 0"
              (click)="printBatch(false)"
            >
              Print Selected Batch ({{ selectedTotalCopies() }} labels)
            </button>
            <button
              mat-stroked-button
              color="primary"
              [disabled]="selectedCount() === 0"
              (click)="printBatch(true)"
            >
              Open Batch Sheet Preview
            </button>
          </div>
        </div>

        <table class="tbl">
          <thead>
            <tr>
              <th style="width: 36px;"></th>
              <th>Product &amp; Variant</th>
              <th>SKU</th>
              <th>Price</th>
              <th>Qty</th>
              <th>Scans</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (q of qrCodes(); track q.id) {
              <tr>
                <td>
                  <input
                    type="checkbox"
                    [checked]="isSelected(q.id)"
                    (change)="toggleRow(q.id, $event)"
                  />
                </td>
                <td>
                  <strong>{{ q.product?.name }}</strong>
                  @if (q.variant) {
                    <div class="variant-sub">
                      {{ q.variant.size ? 'Size: ' + q.variant.size : '' }}
                      {{ q.variant.colour ? ' · Color: ' + q.variant.colour : '' }}
                    </div>
                  }
                  <div class="token-sub"><code>{{ q.qrCodeToken }}</code></div>
                </td>
                <td><code>{{ q.variant?.sku || q.product?.sku }}</code></td>
                <td>
                  {{ (q.variant?.discountPrice ?? q.variant?.sellingPrice ?? q.product?.discountPrice ?? q.product?.sellingPrice) | currency: 'INR' : 'symbol' : '1.0-0' }}
                </td>
                <td>
                  <input
                    type="number"
                    min="1"
                    max="42"
                    class="qty-mini"
                    [ngModel]="rowCopies(q.id)"
                    (ngModelChange)="setRowCopies(q.id, $event)"
                    title="Copies for batch print"
                  />
                </td>
                <td><strong>{{ q.scanCount }}</strong></td>
                <td class="actions-cell">
                  <button mat-stroked-button (click)="previewQrLabel(q.id)">Preview</button>
                  <button mat-flat-button color="primary" (click)="directPrintRow(q.id)">Print Now</button>
                  <button mat-stroked-button color="primary" (click)="openStudioRow(q.id)">Studio</button>
                  <button mat-button color="warn" (click)="deleteQr(q)">Delete</button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </mat-card>

    <mat-card class="panel">
      <h2>AI Clothing Visualisation (Plan-Gated)</h2>
      @if (aiUsage(); as u) {
        <p>Usage this month: <strong>{{ u.usedThisMonth }} / {{ u.monthlyLimit }}</strong> · Provider configured: <strong>{{ u.providerConfigured ? 'YES' : 'NO' }}</strong></p>
        <p class="hint">{{ u.disclaimer }}</p>
      } @else {
        <p class="hint">AI Clothing Visualisation requires an eligible subscription plan and backend AI provider credentials.</p>
      }
    </mat-card>

    <mat-card class="panel">
      <h2>Instagram Advertisement Creative Planner</h2>
      <div class="row">
        <mat-form-field appearance="outline" class="grow"><mat-label>Product / Campaign Focus</mat-label><input matInput [(ngModel)]="igProductName" placeholder="Summer Linen Kurta" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Offer (optional)</mat-label><input matInput [(ngModel)]="igOffer" placeholder="Flat 15% Off" /></mat-form-field>
        <button mat-flat-button color="primary" (click)="draftInstagram()" [disabled]="!igProductName">Generate Copy &amp; Checklist</button>
      </div>
      @if (igDraft(); as d) {
        <div class="draft-box">
          <p><strong>Caption:</strong> {{ d.caption }}</p>
          <p><strong>Hashtags:</strong> {{ d.hashtags.join(' ') }}</p>
          <p><strong>Tracked URL:</strong> <code>{{ d.trackedUrl }}</code></p>
          <p class="hint">{{ d.publishingNote }}</p>
          <button mat-stroked-button (click)="saveCampaign()">Save Campaign Brief</button>
        </div>
      }
    </mat-card>
  `,
  styles: [
    `
      .head { margin-bottom: 16px; }
      .head h1 { margin: 0 0 4px; font-size: 24px; }
      .head p { margin: 0; color: #475569; font-size: 14px; }
      .banner { padding: 10px 14px; border-radius: 8px; margin-bottom: 12px; font-size: 13px; }
      .banner.ok { background: #dcfce7; color: #166534; }
      .banner.err { background: #fee2e2; color: #991b1b; }
      .panel { padding: 20px; margin-bottom: 16px; }
      .panel h2 { margin: 0 0 4px; font-size: 17px; }
      .sub { margin: 0 0 14px; font-size: 13px; color: #64748b; }
      .info-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; margin-bottom: 16px; }
      .info-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; font-size: 12.5px; }
      .info-box strong { display: block; margin-bottom: 6px; color: #0f172a; }
      .info-box ul { margin: 0; padding-left: 18px; color: #475569; line-height: 1.55; }
      .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
      .grow { flex: 1; min-width: 220px; }
      .variant-field { min-width: 190px; }
      .format-field { min-width: 240px; }
      .copies-field { width: 96px; }
      .hint { font-size: 13px; color: #64748b; margin: 4px 0 8px; }
      .batch-bar {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        margin-top: 14px;
        padding: 10px 14px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
      }
      .select-all { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; cursor: pointer; }
      .batch-actions { display: flex; flex-wrap: wrap; gap: 8px; }
      .qty-mini { width: 58px; padding: 5px 6px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; }
      .preview-panel {
        margin: 14px 0;
        padding: 16px;
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        border-radius: 12px;
        display: flex;
        flex-wrap: wrap;
        gap: 20px;
        align-items: center;
      }
      .qr-card-mock {
        width: 310px;
        background: #fff;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        overflow: hidden;
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.08);
      }
      .qr-card-head {
        background: #0f172a;
        color: #fff;
        padding: 8px 12px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
      .qr-card-head .pill { background: rgba(255,255,255,0.18); padding: 2px 8px; border-radius: 99px; font-size: 10px; }
      .qr-card-body { display: flex; gap: 12px; padding: 12px; align-items: center; }
      .qr-svg-wrap { width: 108px; height: 108px; flex: 0 0 108px; border: 1px solid #e2e8f0; border-radius: 6px; padding: 4px; background: #fff; }
      .qr-card-meta { flex: 1; min-width: 0; }
      .qr-card-meta .title { font-size: 13.5px; font-weight: 700; color: #0f172a; margin-bottom: 4px; line-height: 1.25; }
      .qr-card-meta .variant { font-size: 11.5px; color: #475569; margin-bottom: 6px; }
      .qr-card-meta .price { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
      .qr-card-meta .price strong { font-size: 16px; color: #0f172a; }
      .qr-card-meta .mrp { font-size: 12px; color: #94a3b8; text-decoration: line-through; }
      .qr-card-meta .off { font-size: 10.5px; font-weight: 700; background: #dcfce7; color: #166534; padding: 2px 6px; border-radius: 4px; }
      .qr-card-meta .sku { font-size: 11px; font-family: Consolas, monospace; color: #475569; }
      .preview-right { flex: 1; min-width: 260px; }
      .preview-right h3 { margin: 0 0 4px; font-size: 15px; }
      .scan-link { font-size: 12.5px; word-break: break-all; margin: 8px 0 12px; }
      .scan-link a { color: #2563eb; }
      .preview-actions { display: flex; flex-wrap: wrap; gap: 8px; }
      .tbl { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
      .tbl th, .tbl td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: middle; }
      .variant-sub { font-size: 12px; color: #475569; margin-top: 2px; }
      .token-sub { font-size: 11px; color: #64748b; margin-top: 2px; }
      .actions-cell { display: flex; gap: 6px; flex-wrap: wrap; }
      .draft-box { margin-top: 12px; padding: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 13px; }
    `,
  ],
})
export class GrowthStudioPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly modal = inject(PivexaModalService);
  private readonly route = inject(ActivatedRoute);

  readonly products = signal<any[]>([]);
  readonly qrCodes = signal<any[]>([]);
  readonly previewLabel = signal<any | null>(null);
  readonly selectedIds = signal<Set<string>>(new Set());
  readonly batchCopies = signal<Record<string, number>>({});
  readonly aiUsage = signal<any>(null);
  readonly igDraft = signal<any>(null);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  selectedProductId = '';
  selectedVariantId: string | null = null;
  labelFormat = 'MEDIUM_50X25';
  printCopies = 1;
  igProductName = '';
  igOffer = '';

  readonly previewSvg = computed<SafeHtml>(() => {
    const markup = this.previewLabel()?.svgMarkup || '';
    return this.sanitizer.bypassSecurityTrustHtml(markup);
  });

  readonly selectedCount = computed(() => this.selectedIds().size);

  readonly allSelected = computed(() => {
    const list = this.qrCodes();
    return list.length > 0 && list.every((q) => this.selectedIds().has(q.id));
  });

  readonly selectedTotalCopies = computed(() => {
    const ids = this.selectedIds();
    const map = this.batchCopies();
    let total = 0;
    ids.forEach((id) => {
      total += Math.max(1, Math.min(42, Number(map[id] || 1)));
    });
    return total;
  });

  selectedProductVariants(): any[] {
    const product = this.products().find((p) => p.id === this.selectedProductId);
    return Array.isArray(product?.variants) ? product.variants : [];
  }

  ngOnInit(): void {
    const preselectedProductId = this.route.snapshot.queryParamMap.get('productId');
    this.api.listProducts('', 1, 100).subscribe({
      next: (r) => {
        this.products.set(r.items);
        if (preselectedProductId && r.items.some((p) => p.id === preselectedProductId)) {
          this.selectedProductId = preselectedProductId;
        }
      },
      error: () => {},
    });
    this.loadQr();
    this.api.getAiUsage().subscribe({ next: (u) => this.aiUsage.set(u), error: () => {} });
  }

  onProductChanged(): void {
    this.selectedVariantId = null;
  }

  onFormatChanged(): void {
    this.printCopies = this.labelFormat === 'A4_SHEET' ? 21 : 1;
  }

  loadQr(): void {
    this.api.listQrCodes().subscribe({ next: (list) => this.qrCodes.set(list), error: () => {} });
  }

  isSelected(qrId: string): boolean {
    return this.selectedIds().has(qrId);
  }

  toggleRow(qrId: string, ev: Event): void {
    const checked = (ev.target as HTMLInputElement).checked;
    const next = new Set(this.selectedIds());
    if (checked) next.add(qrId);
    else next.delete(qrId);
    this.selectedIds.set(next);
  }

  toggleSelectAll(ev: Event): void {
    const checked = (ev.target as HTMLInputElement).checked;
    if (checked) {
      this.selectedIds.set(new Set(this.qrCodes().map((q) => q.id)));
    } else {
      this.selectedIds.set(new Set());
    }
  }

  rowCopies(qrId: string): number {
    return this.batchCopies()[qrId] ?? 1;
  }

  setRowCopies(qrId: string, value: number): void {
    const clean = Math.max(1, Math.min(42, Math.floor(Number(value) || 1)));
    this.batchCopies.set({ ...this.batchCopies(), [qrId]: clean });
  }

  generateQr(): void {
    if (!this.selectedProductId) return;
    this.error.set(null);
    this.api.generateQr(this.selectedProductId, this.labelFormat, this.selectedVariantId).subscribe({
      next: (created) => {
        this.feedback.set('Scannable Product QR generated! Preview ready below.');
        this.loadQr();
        if (created?.id) {
          this.previewQrLabel(created.id);
        }
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to generate QR.'),
    });
  }

  previewQrLabel(qrId: string): void {
    this.error.set(null);
    this.api.getQrLabel(qrId, this.labelFormat, this.printCopies).subscribe({
      next: (res) => this.previewLabel.set(res),
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to load QR label preview.'),
    });
  }

  directPrintRow(qrId: string): void {
    this.error.set(null);
    this.api.getQrLabel(qrId, this.labelFormat, this.printCopies).subscribe({
      next: (res) => {
        this.previewLabel.set(res);
        this.directPrintHtml(res?.printableHtml || '');
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to print QR label.'),
    });
  }

  openStudioRow(qrId: string): void {
    this.error.set(null);
    const win = preOpenPrintWindow('Loading Printable QR Label Studio...');
    this.api.getQrLabel(qrId, this.labelFormat, this.printCopies).subscribe({
      next: (res) => {
        this.previewLabel.set(res);
        renderIntoPrintWindow(res?.printableHtml || '', win);
      },
      error: (err) => {
        if (win && !win.closed) win.close();
        this.error.set(err?.error?.error?.message || 'Unable to open printable label.');
      },
    });
  }

  printBatch(openInStudio: boolean): void {
    const ids = Array.from(this.selectedIds());
    if (ids.length === 0) return;
    this.error.set(null);

    const copiesMap = this.batchCopies();
    const items = ids.map((qrId) => ({
      qrId,
      copies: Math.max(1, Math.min(42, Number(copiesMap[qrId] || 1))),
    }));
    const batchFormat = this.labelFormat || 'A4_SHEET';
    const win = openInStudio ? preOpenPrintWindow('Building Batch QR Print Sheet...') : null;

    this.api.getBatchQrLabels(items, batchFormat).subscribe({
      next: (res) => {
        if (openInStudio) {
          renderIntoPrintWindow(res?.printableHtml || '', win);
        } else {
          this.directPrintHtml(res?.printableHtml || '');
        }
      },
      error: (err) => {
        if (win && !win.closed) win.close();
        this.error.set(err?.error?.error?.message || 'Unable to generate batch QR sheet.');
      },
    });
  }

  directPrintHtml(html: string): void {
    if (!html) return;
    const ok = printHtmlDirectly(html);
    if (!ok) {
      this.error.set('Could not open print dialog in this browser.');
    }
  }

  openPrintableWindow(labelRes: any): void {
    renderIntoPrintWindow(labelRes?.printableHtml || '');
  }

  downloadQrPng(labelRes: any): void {
    const dataUrl = labelRes?.pngDataUrl;
    if (!dataUrl) return;
    const sku = (labelRes?.labelDetails?.sku || 'product-qr').replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase();
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${sku}-qr.png`;
    a.click();
  }

  downloadQrSvg(labelRes: any): void {
    const svg = labelRes?.svgMarkup;
    if (!svg) return;
    const sku = (labelRes?.labelDetails?.sku || 'product-qr').replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase();
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sku}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async deleteQr(qr: any): Promise<void> {
    const ok = await this.modal.confirm({
      eyebrow: 'QR CODE MANAGEMENT',
      title: 'Delete QR Code?',
      subtitle: `Remove QR label ${qr.qrCodeToken} for "${qr.product?.name}"? Existing printed tags with this token will stop resolving.`,
      tone: 'danger',
      confirmText: 'Delete QR Code',
    });
    if (!ok) return;
    this.error.set(null);
    this.api.deleteQrCode(qr.id).subscribe({
      next: () => {
        this.feedback.set('QR code deleted.');
        if (this.previewLabel()?.id === qr.id) {
          this.previewLabel.set(null);
        }
        const nextSel = new Set(this.selectedIds());
        nextSel.delete(qr.id);
        this.selectedIds.set(nextSel);
        this.loadQr();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to delete QR code.'),
    });
  }

  draftInstagram(): void {
    this.api.generateInstagramCopy({ productName: this.igProductName, offerText: this.igOffer || undefined }).subscribe({
      next: (draft) => this.igDraft.set(draft),
      error: (err) => this.error.set(err?.error?.error?.message || 'Instagram tool requires plan entitlement.'),
    });
  }

  saveCampaign(): void {
    const d = this.igDraft();
    if (!d) return;
    this.api
      .createInstagramCampaign({
        title: `${this.igProductName} IG Campaign`,
        caption: d.caption,
        hashtags: d.hashtags,
        briefText: d.briefText,
        utmCampaign: d.utmCampaign,
      })
      .subscribe({
        next: () => this.feedback.set('Instagram campaign brief saved.'),
        error: (err) => this.error.set(err?.error?.error?.message || 'Failed to save campaign.'),
      });
  }
}
