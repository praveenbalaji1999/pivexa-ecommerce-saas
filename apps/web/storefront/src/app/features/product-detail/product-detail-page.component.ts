import { CurrencyPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Subscription } from 'rxjs';
import { CustomerAuthService } from '../../core/services/customer-auth.service';
import { StoreContextService } from '../../core/services/store-context.service';
import { StorefrontApiService } from '../../core/services/storefront-api.service';
import { StorefrontRealtimeService } from '../../core/services/storefront-realtime.service';
import {
  colourHex,
  discountPercent,
  getAvailableStock,
  isProductOutOfStock,
  resolveProductImage,
  uniqueProductColours,
} from '../../shared/utils/product-image.util';

@Component({
  selector: 'pvx-sf-product-detail',
  standalone: true,
  imports: [CurrencyPipe, FormsModule, RouterLink, MatFormFieldModule, MatInputModule],
  template: `
    <div class="container">
      @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
      @if (error()) { <div class="banner err">{{ error() }}</div> }

      @if (product(); as p) {
        <nav class="crumbs">
          <a routerLink="/">Home</a> / <a routerLink="/catalog">Catalog</a> / <span>{{ p.name }}</span>
        </nav>

        <div class="pdp-grid">
          <div class="gallery-card" [class.oos-gallery]="activeOutOfStock(p)">
            <img [src]="img(p)" [alt]="p.name" />
            @if (activeOutOfStock(p)) {
              <span class="oos-pill">OUT OF STOCK</span>
            } @else if (savings(p) > 0) {
              <span class="sale-pill">SAVE {{ savings(p) }}%</span>
            }
          </div>

          <div class="info-col">
            <span class="cat">{{ p.category?.name || 'Collection' }} · SKU {{ activeSku(p) }}</span>
            <h1>{{ p.name }}</h1>

            <div class="price-box">
              <span class="now">{{ activePrice(p) | currency: currency() : 'symbol' : '1.0-0' }}</span>
              @if (activeMrp(p) > activePrice(p)) {
                <span class="mrp">{{ activeMrp(p) | currency: currency() : 'symbol' : '1.0-0' }}</span>
              }
              <span class="tax-note">Inclusive of all taxes</span>
            </div>

            <div class="availability" [class.av-oos]="activeOutOfStock(p) || remainingToAdd(p) <= 0" [class.av-low]="!activeOutOfStock(p) && remainingToAdd(p) > 0 && remainingToAdd(p) <= 5">
              <span class="av-dot"></span>
              @if (activeOutOfStock(p)) {
                <strong>Currently Out of Stock</strong> — Save to wishlist to check back later.
              } @else if (remainingToAdd(p) <= 0) {
                <strong>All {{ activeStock(p) }} available units are already in your bag!</strong>
              } @else if (inBagCount(p) > 0) {
                <strong>{{ inBagCount(p) }} in your bag</strong> · {{ remainingToAdd(p) }} more left in stock
              } @else if (activeStock(p) <= 5) {
                <strong>Hurry! Only {{ activeStock(p) }} left in stock.</strong>
              } @else {
                <strong>In Stock</strong> ({{ activeStock(p) }} available for immediate dispatch)
              }
            </div>

            <p class="desc">{{ p.description || 'Crafted with attention to detail and enduring quality.' }}</p>

            @if (p.variants && p.variants.length > 0) {
              @if (colours(p).length > 0) {
                <div class="variant-group">
                  <label>Select Colour @if (selectedColour(p)) { — <strong>{{ selectedColour(p) }}</strong> }</label>
                  <div class="variant-pills">
                    @for (col of colours(p); track col) {
                      <button
                        type="button"
                        class="pill colour-pill"
                        [class.selected]="selectedColour(p)?.toLowerCase() === col.toLowerCase()"
                        (click)="selectByColour(p, col)"
                      >
                        <span class="swatch-dot" [style.background]="swatch(col)"></span>
                        {{ col }}
                      </button>
                    }
                  </div>
                </div>
              }

              <div class="variant-group">
                <label>Select Size / Option</label>
                <div class="variant-pills">
                  @for (v of visibleVariants(p); track v.id) {
                    <button
                      type="button"
                      class="pill"
                      [class.selected]="selectedVariantId === v.id"
                      [class.oos-variant]="variantStock(p, v.id) <= 0"
                      (click)="selectVariant(p, v.id)"
                    >
                      @if (v.colour && colours(p).length <= 1) {
                        <span class="swatch-dot" [style.background]="swatch(v.colour)"></span>
                      }
                      {{ v.size || v.colour || v.sku }}
                      @if (variantStock(p, v.id) <= 0) { (Sold Out) }
                    </button>
                  }
                </div>
              </div>
            }

            <div class="qty-row">
              <label>Quantity @if (inBagCount(p) > 0) { ({{ inBagCount(p) }} in bag) }</label>
              <div class="stepper">
                <button type="button" [disabled]="activeOutOfStock(p) || remainingToAdd(p) <= 0" (click)="quantity = quantity > 1 ? quantity - 1 : 1">&minus;</button>
                <span>{{ activeOutOfStock(p) || remainingToAdd(p) <= 0 ? 0 : quantity }}</span>
                <button type="button" [disabled]="activeOutOfStock(p) || quantity >= remainingToAdd(p)" (click)="quantity = quantity + 1">+</button>
              </div>
            </div>

            <div class="cta-row">
              <button
                type="button"
                class="btn-bag"
                [disabled]="activeOutOfStock(p) || remainingToAdd(p) <= 0"
                (click)="addToCart(p.id)"
              >
                @if (activeOutOfStock(p)) {
                  Currently Out of Stock
                } @else if (remainingToAdd(p) <= 0) {
                  All {{ activeStock(p) }} in Bag — Open Bag
                } @else if (inBagCount(p) > 0) {
                  Add More to Bag ({{ inBagCount(p) }} added)
                } @else {
                  Add to Shopping Bag
                }
              </button>
              <button type="button" class="btn-wish" (click)="saveWishlist(p.id)">Save to Wishlist</button>
            </div>

            <div class="perks">
              <div><strong>Free Delivery</strong> across India on all orders</div>
              <div><strong>Cash on Delivery</strong> &amp; secure online checkout available</div>
              <div><strong>Easy 7-Day Returns</strong> for unworn items with tags</div>
            </div>
          </div>
        </div>

        <section class="reviews-panel">
          <h2>Customer Reviews ({{ p.reviews?.length || 0 }})</h2>
          @for (r of p.reviews || []; track r.id) {
            <div class="review-item">
              <strong>{{ r.customer?.fullName || 'Verified Shopper' }} · {{ r.rating }}/5 ★</strong>
              <p>{{ r.comment }}</p>
            </div>
          }
          @if (auth.isAuthenticated()) {
            <div class="review-form">
              <mat-form-field appearance="outline"><mat-label>Rating (1–5)</mat-label><input matInput type="number" min="1" max="5" [(ngModel)]="reviewRating" /></mat-form-field>
              <mat-form-field appearance="outline" class="grow"><mat-label>Share your feedback</mat-label><input matInput [(ngModel)]="reviewComment" /></mat-form-field>
              <button type="button" class="btn-wish" (click)="submitReview(p.id)">Submit Review</button>
            </div>
          }
        </section>
      }
    </div>
  `,
  styles: [
    `
      .container { max-width: 1200px; margin: 0 auto; padding: 28px 24px; }
      .banner { padding: 12px 16px; border-radius: 10px; margin-bottom: 16px; font-size: 13px; font-weight: 500; }
      .banner.ok { background: #dcfce7; color: #166534; }
      .banner.err { background: #fee2e2; color: #991b1b; }
      .crumbs { font-size: 12px; color: var(--pvx-muted); margin-bottom: 20px; }
      .crumbs a { text-decoration: none; }
      .pdp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; align-items: start; margin-bottom: 48px; }
      .gallery-card {
        position: relative;
        aspect-ratio: 4 / 5;
        background: #f5f3ef;
        border-radius: 20px;
        overflow: hidden;
        border: 1px solid var(--pvx-border);
      }
      .gallery-card img { width: 100%; height: 100%; object-fit: cover; }
      .sale-pill { position: absolute; top: 16px; left: 16px; background: #dc2626; color: #fff; font-size: 12px; font-weight: 700; padding: 6px 12px; border-radius: 999px; }
      .oos-pill { position: absolute; top: 16px; left: 16px; background: rgba(15, 23, 42, 0.92); color: #fff; font-size: 12px; font-weight: 800; letter-spacing: 0.08em; padding: 6px 14px; border-radius: 999px; }
      .oos-gallery img { filter: grayscale(0.55); opacity: 0.72; }
      .availability {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 10px 14px;
        border-radius: 10px;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        color: #065f46;
        font-size: 13px;
        margin-bottom: 18px;
      }
      .av-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; flex-shrink: 0; }
      .availability.av-low { background: #fffbeb; border-color: #fde68a; color: #92400e; }
      .availability.av-low .av-dot { background: #d97706; }
      .availability.av-oos { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
      .availability.av-oos .av-dot { background: #dc2626; }
      .pill.oos-variant { opacity: 0.55; text-decoration: line-through; }
      .btn-bag:disabled { background: #94a3b8; cursor: not-allowed; }
      .cat { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--pvx-muted); }
      .info-col h1 { font-family: var(--pvx-font-serif); font-size: 34px; margin: 8px 0 14px; line-height: 1.15; }
      .price-box { display: flex; align-items: baseline; gap: 12px; margin-bottom: 18px; flex-wrap: wrap; }
      .now { font-size: 28px; font-weight: 700; color: var(--pvx-ink); }
      .mrp { font-size: 16px; color: #94a3b8; text-decoration: line-through; }
      .tax-note { font-size: 12px; color: #16a34a; font-weight: 600; }
      .desc { color: #334155; font-size: 15px; line-height: 1.65; margin: 0 0 22px; }
      .variant-group { margin-bottom: 20px; }
      .variant-group label, .qty-row label { display: block; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; margin-bottom: 8px; }
      .variant-pills { display: flex; gap: 10px; flex-wrap: wrap; }
      .pill { display: inline-flex; align-items: center; gap: 7px; min-width: 52px; padding: 10px 16px; border-radius: 10px; border: 1.5px solid #cbd5e1; background: #ffffff; font-weight: 600; cursor: pointer; }
      .pill.selected { background: var(--pvx-primary); color: #ffffff; border-color: var(--pvx-primary); }
      .swatch-dot { width: 13px; height: 13px; border-radius: 50%; border: 1px solid rgba(15, 23, 42, 0.25); display: inline-block; flex-shrink: 0; }
      .qty-row { margin-bottom: 24px; }
      .stepper { display: inline-flex; align-items: center; border: 1.5px solid #cbd5e1; border-radius: 10px; background: #ffffff; }
      .stepper button { width: 38px; height: 38px; border: none; background: transparent; font-size: 18px; cursor: pointer; }
      .stepper span { width: 40px; text-align: center; font-weight: 600; }
      .cta-row { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 24px; }
      .btn-bag { flex: 1; min-width: 200px; background: var(--pvx-primary); color: #ffffff; border: none; border-radius: 12px; padding: 15px 24px; font-size: 15px; font-weight: 700; cursor: pointer; }
      .btn-wish { background: #ffffff; color: var(--pvx-ink); border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 14px 20px; font-size: 14px; font-weight: 600; cursor: pointer; }
      .perks { border-top: 1px solid var(--pvx-border); padding-top: 18px; display: flex; flex-direction: column; gap: 8px; font-size: 13px; color: #475569; }
      .reviews-panel { background: #ffffff; border: 1px solid var(--pvx-border); border-radius: 16px; padding: 28px; }
      .reviews-panel h2 { font-family: var(--pvx-font-serif); margin: 0 0 16px; font-size: 22px; }
      .review-item { padding: 12px 0; border-bottom: 1px solid var(--pvx-border); }
      .review-form { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-top: 16px; }
      .grow { flex: 1; min-width: 220px; }
      @media (max-width: 840px) { .pdp-grid { grid-template-columns: 1fr; } }
    `,
  ],
})
export class ProductDetailPageComponent implements OnInit, OnDestroy {
  readonly store = inject(StoreContextService);
  readonly auth = inject(CustomerAuthService);
  private readonly api = inject(StorefrontApiService);
  private readonly realtime = inject(StorefrontRealtimeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private stockSub?: Subscription;
  private currentSlug = '';

  readonly product = signal<any>(null);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  selectedVariantId: string | null = null;
  quantity = 1;
  reviewRating = 5;
  reviewComment = '';

  currency(): string {
    return this.store.branding()?.currency || 'INR';
  }
  img(p: any): string {
    return resolveProductImage(p);
  }
  savings(p: any): number {
    return discountPercent(this.activeMrp(p), this.activePrice(p));
  }
  activeVariant(p: any): any | null {
    if (!this.selectedVariantId || !Array.isArray(p?.variants)) return null;
    return p.variants.find((v: any) => v.id === this.selectedVariantId) || null;
  }
  activeSku(p: any): string {
    return this.activeVariant(p)?.sku || p?.sku || '';
  }
  activePrice(p: any): number {
    const v = this.activeVariant(p);
    if (v) return Number(v.discountPrice ?? v.sellingPrice ?? p?.discountPrice ?? p?.sellingPrice ?? 0);
    return Number(p?.discountPrice ?? p?.sellingPrice ?? 0);
  }
  activeMrp(p: any): number {
    const v = this.activeVariant(p);
    if (v) return Number(v.sellingPrice ?? p?.sellingPrice ?? 0);
    return Number(p?.sellingPrice ?? 0);
  }
  colours(p: any): string[] {
    return uniqueProductColours(p);
  }
  swatch(c?: string): string {
    return colourHex(c);
  }
  selectedColour(p: any): string | null {
    const v = p?.variants?.find((item: any) => item.id === this.selectedVariantId);
    return v?.colour || null;
  }
  visibleVariants(p: any): any[] {
    const all = Array.isArray(p?.variants) ? p.variants : [];
    const activeCol = this.selectedColour(p)?.toLowerCase();
    if (!activeCol || this.colours(p).length <= 1) return all;
    const matched = all.filter((v: any) => (v.colour || '').toLowerCase() === activeCol);
    return matched.length ? matched : all;
  }
  selectByColour(p: any, col: string): void {
    const matched = (p?.variants || []).filter(
      (v: any) => (v.colour || '').toLowerCase() === col.toLowerCase(),
    );
    const preferred = matched.find((v: any) => getAvailableStock(p, v.id) > 0) || matched[0];
    if (preferred) this.selectVariant(p, preferred.id);
  }
  variantStock(p: any, variantId: string): number {
    return getAvailableStock(p, variantId);
  }
  activeStock(p: any): number {
    return getAvailableStock(p, this.selectedVariantId);
  }
  inBagCount(p: any): number {
    return this.api.qtyInCart(p.id, this.selectedVariantId);
  }
  remainingToAdd(p: any): number {
    return Math.max(0, this.activeStock(p) - this.inBagCount(p));
  }
  activeOutOfStock(p: any): boolean {
    return isProductOutOfStock(p, this.selectedVariantId);
  }
  selectVariant(p: any, variantId: string): void {
    this.selectedVariantId = variantId;
    const avail = getAvailableStock(p, variantId);
    if (avail > 0 && this.quantity > avail) this.quantity = avail;
  }

  ngOnInit(): void {
    this.currentSlug = this.route.snapshot.paramMap.get('slug') || '';
    this.loadProduct(true);
    this.stockSub = this.realtime.stockUpdated$.subscribe((evt) => {
      const current = this.product();
      if (!current) return;
      if (!evt.productIds?.length || evt.productIds.includes(current.id)) {
        this.loadProduct(false);
      }
    });
  }

  ngOnDestroy(): void {
    this.stockSub?.unsubscribe();
  }

  private loadProduct(pickDefaultVariant: boolean): void {
    this.api.getProductBySlug(this.currentSlug).subscribe({
      next: (p) => {
        this.product.set(p);
        if (pickDefaultVariant && p.variants?.length) {
          const firstInStock = p.variants.find((v: any) => getAvailableStock(p, v.id) > 0);
          this.selectedVariantId = (firstInStock || p.variants[0]).id;
        }
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Product not found.'),
    });
  }

  addToCart(productId: string): void {
    const p = this.product();
    if (p && this.activeOutOfStock(p)) {
      this.error.set('This item is currently out of stock.');
      return;
    }
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth']);
      return;
    }
    this.feedback.set(null);
    this.error.set(null);
    this.api.addToCart(productId, this.quantity, this.selectedVariantId).subscribe({
      next: () => {
        const added = this.quantity;
        const p2 = this.product();
        const rem = p2 ? this.remainingToAdd(p2) : 0;
        this.quantity = rem > 0 ? 1 : 0;
        this.feedback.set(
          `Added ${added} to your bag (${p2 ? this.inBagCount(p2) : added} in bag · ${rem} left in stock).`,
        );
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to add to bag.'),
    });
  }

  saveWishlist(productId: string): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth']);
      return;
    }
    this.api.addWishlist(productId, this.selectedVariantId).subscribe({
      next: () => this.feedback.set('Saved to your wishlist.'),
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to save to wishlist.'),
    });
  }

  submitReview(productId: string): void {
    this.api.submitReview({ productId, rating: this.reviewRating, comment: this.reviewComment }).subscribe({
      next: () => {
        this.reviewComment = '';
        this.feedback.set('Thank you! Your review has been submitted for approval.');
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to submit review.'),
    });
  }
}
