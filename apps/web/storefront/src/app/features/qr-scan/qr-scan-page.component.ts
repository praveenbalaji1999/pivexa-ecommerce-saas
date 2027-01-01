import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CustomerAuthService } from '../../core/services/customer-auth.service';
import { StoreContextService } from '../../core/services/store-context.service';
import { StorefrontApiService } from '../../core/services/storefront-api.service';
import { discountPercent, resolveProductImage } from '../../shared/utils/product-image.util';

@Component({
  selector: 'pvx-sf-qr-scan',
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  template: `
    <div class="qr-wrap">
      @if (loading()) {
        <div class="state-card">
          <div class="spinner"></div>
          <h2>Verifying Product QR Code...</h2>
          <p>Fetching live price, variants, and stock availability from the store.</p>
        </div>
      } @else if (error()) {
        <div class="state-card err">
          <h2>QR Code Could Not Be Verified</h2>
          <p>{{ error() }}</p>
          <a routerLink="/catalog" class="btn-primary">Browse Store Catalog</a>
        </div>
      } @else if (scan(); as s) {
        <div class="verified-bar">
          <span class="check-badge">&#10003; Verified Authentic Product</span>
          <span class="scan-meta">{{ s.tenant?.storeName }} · Scanned {{ s.scanCount }} {{ s.scanCount === 1 ? 'time' : 'times' }}</span>
        </div>

        @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
        @if (cartError()) { <div class="banner err">{{ cartError() }}</div> }

        <div class="scan-card">
          <div class="photo-col" [class.oos]="activeStock() <= 0">
            <img [src]="productImage()" [alt]="s.product?.name" />
            @if (activeStock() <= 0) {
              <span class="badge oos">OUT OF STOCK</span>
            } @else if (savingsPct() > 0) {
              <span class="badge sale">SAVE {{ savingsPct() }}%</span>
            }
          </div>

          <div class="details-col">
            <div class="eyebrow">
              <span>{{ s.product?.category?.name || 'Store Collection' }}</span>
              <span>·</span>
              <span>SKU: <code>{{ activeSku() }}</code></span>
              @if (activeBarcode()) {
                <span>·</span>
                <span>Barcode: <code>{{ activeBarcode() }}</code></span>
              }
            </div>

            <h1>{{ s.product?.name }}</h1>

            <div class="price-row">
              <span class="now">{{ activeSellingPrice() | currency: currency() : 'symbol' : '1.0-0' }}</span>
              @if (hasDiscount()) {
                <span class="mrp">{{ activeMrp() | currency: currency() : 'symbol' : '1.0-0' }}</span>
                <span class="save-chip">{{ savingsPct() }}% OFF</span>
              }
            </div>
            <div class="tax-note">
              {{ Number(s.product?.taxRate || 0) > 0 ? 'Inclusive of ' + s.product.taxRate + '% GST' : 'Inclusive of all taxes' }}
            </div>

            <div
              class="stock-pill"
              [class.in-stock]="activeStock() > 5"
              [class.low-stock]="activeStock() > 0 && activeStock() <= 5"
              [class.no-stock]="activeStock() <= 0"
            >
              <span class="dot"></span>
              @if (activeStock() <= 0) {
                Currently Out of Stock
              } @else if (activeStock() <= 5) {
                Hurry! Only {{ activeStock() }} left in stock
              } @else {
                In Stock · {{ activeStock() }} units ready to ship
              }
            </div>

            @if (s.variant) {
              <div class="tagged-variant">
                <strong>Tagged Item Spec:</strong>
                @if (s.variant.size) { <span class="spec-chip">Size: {{ s.variant.size }}</span> }
                @if (s.variant.colour) { <span class="spec-chip">Color: {{ s.variant.colour }}</span> }
                @if (s.variant.material) { <span class="spec-chip">{{ s.variant.material }}</span> }
              </div>
            }

            @if (s.product?.variants?.length > 0) {
              <div class="variants-block">
                <label>Available Sizes / Variants</label>
                <div class="variant-pills">
                  @for (v of s.product.variants; track v.id) {
                    <button
                      type="button"
                      class="v-pill"
                      [class.active]="selectedVariantId() === v.id"
                      [class.sold-out]="v.availableStock <= 0"
                      (click)="selectVariant(v)"
                    >
                      {{ v.size || v.colour || v.sku }}
                      @if (v.colour && v.size) { · {{ v.colour }} }
                      @if (v.availableStock <= 0) { (Sold Out) }
                    </button>
                  }
                </div>
              </div>
            }

            @if (s.product?.description) {
              <p class="desc">{{ s.product.description }}</p>
            }

            <div class="actions">
              <button
                type="button"
                class="btn-primary"
                [disabled]="activeStock() <= 0 || adding()"
                (click)="addToBag()"
              >
                @if (activeStock() <= 0) {
                  Out of Stock
                } @else if (adding()) {
                  Adding to Bag...
                } @else {
                  Add to Shopping Bag
                }
              </button>
              <a [routerLink]="['/product', s.product?.slug]" class="btn-secondary">View Full Product Details</a>
            </div>

            <div class="store-footer">
              <div><strong>{{ s.tenant?.storeName }}</strong></div>
              @if (s.tenant?.tagline) { <div class="muted">{{ s.tenant.tagline }}</div> }
              <div class="muted">
                @if (s.tenant?.supportPhone) { <span>Support: {{ s.tenant.supportPhone }}</span> }
                @if (s.tenant?.supportPhone && s.tenant?.supportEmail) { <span> · </span> }
                @if (s.tenant?.supportEmail) { <span>{{ s.tenant.supportEmail }}</span> }
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .qr-wrap { max-width: 960px; margin: 24px auto 48px; padding: 0 16px; }
      .state-card { text-align: center; padding: 48px 24px; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; }
      .state-card.err { border-color: #fecaca; background: #fef2f2; color: #991b1b; }
      .spinner { width: 32px; height: 32px; border: 3px solid #e2e8f0; border-top-color: var(--pvx-primary, #0f172a); border-radius: 50%; margin: 0 auto 14px; animation: spin 0.8s linear infinite; }
      @keyframes spin { to { transform: rotate(360deg); } }

      .verified-bar {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        color: #065f46;
        padding: 10px 16px;
        border-radius: 12px;
        margin-bottom: 16px;
        font-size: 13px;
      }
      .check-badge { font-weight: 700; }
      .scan-meta { font-size: 12.5px; color: #047857; }

      .banner { padding: 10px 14px; border-radius: 8px; margin-bottom: 12px; font-size: 13px; }
      .banner.ok { background: #dcfce7; color: #166534; }
      .banner.err { background: #fee2e2; color: #991b1b; }

      .scan-card {
        display: grid;
        grid-template-columns: minmax(260px, 380px) 1fr;
        gap: 28px;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 18px;
        padding: 24px;
        box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
      }
      @media (max-width: 760px) {
        .scan-card { grid-template-columns: 1fr; padding: 16px; gap: 18px; }
      }

      .photo-col { position: relative; border-radius: 14px; overflow: hidden; background: #f8fafc; aspect-ratio: 4 / 5; }
      .photo-col img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .photo-col.oos img { filter: grayscale(0.45); opacity: 0.85; }
      .badge { position: absolute; top: 12px; left: 12px; padding: 5px 10px; border-radius: 99px; font-size: 11px; font-weight: 800; letter-spacing: 0.04em; }
      .badge.sale { background: #16a34a; color: #fff; }
      .badge.oos { background: #dc2626; color: #fff; }

      .eyebrow { display: flex; flex-wrap: wrap; gap: 6px; font-size: 12px; color: #64748b; margin-bottom: 6px; }
      .details-col h1 { margin: 0 0 12px; font-size: 26px; line-height: 1.2; color: #0f172a; }
      .price-row { display: flex; align-items: baseline; flex-wrap: wrap; gap: 10px; }
      .price-row .now { font-size: 28px; font-weight: 800; color: #0f172a; }
      .price-row .mrp { font-size: 16px; color: #94a3b8; text-decoration: line-through; }
      .save-chip { font-size: 12px; font-weight: 700; background: #dcfce7; color: #166534; padding: 3px 8px; border-radius: 6px; }
      .tax-note { font-size: 12px; color: #64748b; margin: 4px 0 14px; }

      .stock-pill { display: inline-flex; align-items: center; gap: 8px; padding: 7px 12px; border-radius: 99px; font-size: 13px; font-weight: 600; margin-bottom: 14px; }
      .stock-pill .dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
      .stock-pill.in-stock { background: #ecfdf5; color: #047857; }
      .stock-pill.low-stock { background: #fffbeb; color: #b45309; }
      .stock-pill.no-stock { background: #fef2f2; color: #b91c1c; }

      .tagged-variant { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 14px; font-size: 13px; }
      .spec-chip { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 3px 10px; border-radius: 99px; font-size: 12px; font-weight: 600; color: #334155; }

      .variants-block { margin-bottom: 16px; }
      .variants-block label { display: block; font-size: 12.5px; font-weight: 600; color: #475569; margin-bottom: 8px; }
      .variant-pills { display: flex; flex-wrap: wrap; gap: 8px; }
      .v-pill { padding: 7px 12px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
      .v-pill.active { background: var(--pvx-primary, #0f172a); color: #fff; border-color: var(--pvx-primary, #0f172a); }
      .v-pill.sold-out { opacity: 0.55; }

      .desc { font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 18px; }

      .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; }
      .btn-primary, .btn-secondary {
        padding: 12px 20px;
        border-radius: 10px;
        font-size: 14px;
        font-weight: 700;
        text-decoration: none;
        cursor: pointer;
        border: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .btn-primary { background: var(--pvx-primary, #0f172a); color: #fff; }
      .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
      .btn-secondary { background: #f1f5f9; color: #0f172a; border: 1px solid #cbd5e1; }

      .store-footer { border-top: 1px solid #e2e8f0; padding-top: 14px; font-size: 12.5px; display: flex; flex-direction: column; gap: 3px; }
      .muted { color: #64748b; }
    `,
  ],
})
export class QrScanPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(StorefrontApiService);
  private readonly auth = inject(CustomerAuthService);
  private readonly storeCtx = inject(StoreContextService);

  readonly Number = Number;
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly scan = signal<any | null>(null);
  readonly selectedVariantId = signal<string | null>(null);
  readonly adding = signal(false);
  readonly feedback = signal<string | null>(null);
  readonly cartError = signal<string | null>(null);

  ngOnInit(): void {
    const token = this.route.snapshot.paramMap.get('token');
    if (!token) {
      this.loading.set(false);
      this.error.set('Missing QR token in scan link.');
      return;
    }

    this.api.resolveQrScan(token).subscribe({
      next: (data) => {
        this.scan.set(data);
        if (data?.variant?.id) {
          this.selectedVariantId.set(data.variant.id);
        } else if (data?.product?.variants?.length > 0) {
          const firstInStock = data.product.variants.find((v: any) => v.availableStock > 0) || data.product.variants[0];
          this.selectedVariantId.set(firstInStock.id);
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.error?.message || 'This QR code is invalid, expired, or belongs to another store.');
        this.loading.set(false);
      },
    });
  }

  currency(): string {
    return this.scan()?.tenant?.currency || this.storeCtx.branding()?.currency || 'INR';
  }

  activeVariant(): any | null {
    const s = this.scan();
    const id = this.selectedVariantId();
    if (!s || !id) return s?.variant || null;
    return s.product?.variants?.find((v: any) => v.id === id) || s.variant || null;
  }

  activeSku(): string {
    return this.activeVariant()?.sku || this.scan()?.product?.sku || '';
  }

  activeBarcode(): string | null {
    return this.activeVariant()?.barcode || this.scan()?.product?.barcode || null;
  }

  activeMrp(): number {
    const v = this.activeVariant();
    return Number(v?.sellingPrice ?? this.scan()?.product?.sellingPrice ?? 0);
  }

  activeSellingPrice(): number {
    const v = this.activeVariant();
    const p = this.scan()?.product;
    const rawDiscount = v?.discountPrice ?? p?.discountPrice;
    const mrp = this.activeMrp();
    const dp = rawDiscount !== null && rawDiscount !== undefined ? Number(rawDiscount) : null;
    return dp !== null && dp > 0 && dp < mrp ? dp : mrp;
  }

  hasDiscount(): boolean {
    return this.activeSellingPrice() < this.activeMrp();
  }

  savingsPct(): number {
    return discountPercent(this.activeMrp(), this.hasDiscount() ? this.activeSellingPrice() : null);
  }

  activeStock(): number {
    const v = this.activeVariant();
    if (v && typeof v.availableStock === 'number') return v.availableStock;
    return Number(this.scan()?.product?.availableStock ?? 0);
  }

  productImage(): string {
    return resolveProductImage(this.scan()?.product);
  }

  selectVariant(variant: any): void {
    this.selectedVariantId.set(variant.id);
    this.feedback.set(null);
    this.cartError.set(null);
  }

  addToBag(): void {
    const product = this.scan()?.product;
    if (!product) return;
    if (!this.auth.isAuthenticated()) {
      this.router.navigate(['/auth'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.adding.set(true);
    this.cartError.set(null);
    this.api.addToCart(product.id, 1, this.selectedVariantId()).subscribe({
      next: () => {
        this.adding.set(false);
        this.feedback.set('Added to your shopping bag!');
      },
      error: (err) => {
        this.adding.set(false);
        this.cartError.set(err?.error?.error?.message || 'Unable to add item to bag.');
      },
    });
  }
}
