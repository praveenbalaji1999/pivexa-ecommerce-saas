import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { CustomerAuthService } from '../../core/services/customer-auth.service';
import { StorefrontApiService } from '../../core/services/storefront-api.service';
import { colourHex, resolveProductImage } from '../../shared/utils/product-image.util';

@Component({
  selector: 'pvx-sf-cart',
  standalone: true,
  imports: [CurrencyPipe, FormsModule, RouterLink, MatFormFieldModule, MatInputModule],
  template: `
    <div class="container">
      <span class="eyebrow">SHOPPING BAG</span>
      <h1>Your Selected Styles</h1>

      @if (!auth.isAuthenticated()) {
        <div class="empty-card">
          <p>Sign in to view your shopping bag, apply promo codes, and checkout securely.</p>
          <a routerLink="/auth" class="btn-primary">Sign In / Create Account</a>
        </div>
      } @else if (cart(); as c) {
        @if (error()) { <div class="err">{{ error() }}</div> }
        @if (!c.items || c.items.length === 0) {
          <div class="empty-card">
            <p>Your shopping bag is currently empty.</p>
            <a routerLink="/catalog" class="btn-primary">Explore Collection</a>
          </div>
        } @else {
          <div class="cart-grid">
            <div class="items-panel">
              @for (item of c.items; track item.id) {
                <div class="cart-row">
                  <img [src]="img(item.product)" [alt]="item.product?.name" class="thumb" />
                  <div class="meta">
                    <a [routerLink]="['/product', item.product?.slug]" class="title">{{ item.product?.name }}</a>
                    @if (item.variant) {
                      <span class="sub var-sub">
                        @if (item.variant.colour) {
                          <span class="swatch-dot" [style.background]="swatch(item.variant.colour)"></span>
                          {{ item.variant.colour }} ·
                        }
                        Size: {{ item.variant.size || item.variant.sku }}
                      </span>
                    }
                    <div class="unit">{{ item.unitPriceSnapshot | currency: c.currency : 'symbol' : '1.0-0' }}</div>
                  </div>
                  <div class="qty-controls">
                    <button (click)="updateQty(item.id, item.quantity - 1)">&minus;</button>
                    <span>{{ item.quantity }}</span>
                    <button (click)="updateQty(item.id, item.quantity + 1)">+</button>
                  </div>
                  <button class="remove-btn" (click)="remove(item.id)">Remove</button>
                </div>
              }
            </div>

            <aside class="summary-panel">
              <h2>Order Summary</h2>
              <div class="coupon-box">
                <mat-form-field appearance="outline" class="grow"><mat-label>Promo Code (try WELCOME10)</mat-label><input matInput [(ngModel)]="couponCode" /></mat-form-field>
                <button class="btn-apply" (click)="applyCoupon()">Apply</button>
              </div>
              <div class="line"><span>Subtotal</span><strong>{{ c.subtotal | currency: c.currency : 'symbol' : '1.0-2' }}</strong></div>
              <div class="line discount"><span>Discount</span><strong>-{{ c.discountAmount | currency: c.currency : 'symbol' : '1.0-2' }}</strong></div>
              <div class="line"><span>Estimated Tax</span><strong>{{ c.taxAmount | currency: c.currency : 'symbol' : '1.0-2' }}</strong></div>
              <div class="line total"><span>Total</span><strong>{{ c.totalAmount | currency: c.currency : 'symbol' : '1.0-2' }}</strong></div>
              <a routerLink="/checkout" class="btn-checkout">Proceed to Checkout &rarr;</a>
            </aside>
          </div>
        }
      }
    </div>
  `,
  styles: [
    `
      .container { max-width: 1200px; margin: 0 auto; padding: 32px 24px; }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pvx-accent); }
      h1 { font-family: var(--pvx-font-serif); font-size: 32px; margin: 4px 0 24px; }
      .err { padding: 12px 16px; background: #fee2e2; color: #991b1b; border-radius: 10px; margin-bottom: 16px; font-size: 13px; }
      .empty-card { background: #ffffff; border: 1px solid var(--pvx-border); border-radius: 16px; padding: 40px; text-align: center; }
      .empty-card p { color: var(--pvx-muted); margin: 0 0 18px; }
      .btn-primary { display: inline-block; background: var(--pvx-primary); color: #fff; padding: 12px 24px; border-radius: 999px; font-weight: 600; text-decoration: none; }
      .cart-grid { display: grid; grid-template-columns: 1.5fr 1fr; gap: 28px; align-items: start; }
      .items-panel, .summary-panel { background: #ffffff; border: 1px solid var(--pvx-border); border-radius: 16px; padding: 24px; }
      .cart-row { display: flex; align-items: center; gap: 16px; padding: 14px 0; border-bottom: 1px solid var(--pvx-border); }
      .cart-row:last-child { border-bottom: none; }
      .thumb { width: 72px; height: 90px; object-fit: cover; border-radius: 10px; background: #f5f3ef; }
      .meta { flex: 1; display: flex; flex-direction: column; gap: 4px; }
      .title { font-weight: 600; text-decoration: none; color: var(--pvx-ink); }
      .sub { font-size: 12px; color: var(--pvx-muted); }
      .var-sub { display: inline-flex; align-items: center; gap: 5px; }
      .swatch-dot { width: 10px; height: 10px; border-radius: 50%; border: 1px solid rgba(15, 23, 42, 0.25); display: inline-block; }
      .unit { font-weight: 700; font-size: 15px; }
      .qty-controls { display: inline-flex; align-items: center; border: 1px solid #cbd5e1; border-radius: 8px; }
      .qty-controls button { width: 32px; height: 32px; border: none; background: transparent; cursor: pointer; font-size: 16px; }
      .qty-controls span { width: 28px; text-align: center; font-weight: 600; font-size: 13px; }
      .remove-btn { border: none; background: transparent; color: #dc2626; font-size: 12px; font-weight: 600; cursor: pointer; }
      .summary-panel h2 { font-family: var(--pvx-font-serif); margin: 0 0 16px; font-size: 22px; }
      .coupon-box { display: flex; gap: 8px; align-items: center; margin-bottom: 10px; }
      .grow { flex: 1; }
      .btn-apply { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px 16px; font-weight: 600; cursor: pointer; margin-bottom: 20px; }
      .line { display: flex; justify-content: space-between; padding: 8px 0; font-size: 14px; color: #475569; }
      .line.discount strong { color: #16a34a; }
      .line.total { border-top: 1px solid var(--pvx-border); margin-top: 8px; padding-top: 14px; font-size: 18px; color: var(--pvx-ink); }
      .btn-checkout { display: block; text-align: center; margin-top: 18px; background: var(--pvx-primary); color: #fff; padding: 14px; border-radius: 12px; font-weight: 700; text-decoration: none; }
      @media (max-width: 840px) { .cart-grid { grid-template-columns: 1fr; } }
    `,
  ],
})
export class CartPageComponent implements OnInit {
  readonly auth = inject(CustomerAuthService);
  private readonly api = inject(StorefrontApiService);

  readonly cart = signal<any>(null);
  readonly error = signal<string | null>(null);
  couponCode = '';

  img(p: any): string {
    return resolveProductImage(p);
  }
  swatch(c?: string): string {
    return colourHex(c);
  }

  ngOnInit(): void {
    if (this.auth.isAuthenticated()) this.load();
  }

  load(): void {
    this.api.getCart().subscribe({ next: (c) => this.cart.set(c), error: () => {} });
  }

  updateQty(itemId: string, qty: number): void {
    if (qty < 1) {
      this.remove(itemId);
      return;
    }
    this.api.updateCartItem(itemId, qty).subscribe({ next: (c) => this.cart.set(c) });
  }

  remove(itemId: string): void {
    this.api.removeCartItem(itemId).subscribe({ next: (c) => this.cart.set(c) });
  }

  applyCoupon(): void {
    if (!this.couponCode.trim()) return;
    this.error.set(null);
    this.api.applyCoupon(this.couponCode.trim()).subscribe({
      next: (c) => this.cart.set(c),
      error: (err) => this.error.set(err?.error?.error?.message || 'Invalid coupon.'),
    });
  }
}
