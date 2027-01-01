import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StorefrontApiService } from '../../core/services/storefront-api.service';
import { resolveProductImage } from '../../shared/utils/product-image.util';

@Component({
  selector: 'pvx-sf-account',
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  template: `
    <div class="container">
      <span class="eyebrow">CUSTOMER PROFILE</span>
      <h1>My Account &amp; Saved Wishlist</h1>

      @if (profile(); as p) {
        <div class="profile-card">
          <div class="avatar">{{ (p.fullName || 'U').slice(0, 1).toUpperCase() }}</div>
          <div>
            <h2>{{ p.fullName }}</h2>
            <p>{{ p.email }} · {{ p.phone || 'Add phone number during checkout' }}</p>
          </div>
        </div>
      }

      <section class="panel">
        <h2>Saved Wishlist ({{ wishlist().length }})</h2>
        @if (wishlist().length === 0) {
          <p class="sub">No saved styles yet. Tap ♡ on any product to save it for later.</p>
        } @else {
          <div class="wish-grid">
            @for (w of wishlist(); track w.id) {
              <article class="wish-card">
                <a [routerLink]="['/product', w.product?.slug]"><img [src]="img(w.product)" [alt]="w.product?.name" /></a>
                <div class="w-body">
                  <a [routerLink]="['/product', w.product?.slug]" class="w-title">{{ w.product?.name }}</a>
                  <div class="w-price">{{ (w.product?.discountPrice ?? w.product?.sellingPrice) | currency: 'INR' : 'symbol' : '1.0-0' }}</div>
                  <button class="rm" (click)="removeWish(w.id)">Remove</button>
                </div>
              </article>
            }
          </div>
        }
      </section>
    </div>
  `,
  styles: [
    `
      .container { max-width: 1120px; margin: 0 auto; padding: 32px 24px; }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pvx-accent); }
      h1 { font-family: var(--pvx-font-serif); font-size: 32px; margin: 4px 0 24px; }
      .profile-card {
        display: flex;
        align-items: center;
        gap: 18px;
        background: #ffffff;
        border: 1px solid var(--pvx-border);
        border-radius: 18px;
        padding: 22px 24px;
        margin-bottom: 24px;
      }
      .avatar { width: 54px; height: 54px; border-radius: 999px; background: var(--pvx-primary); color: #fff; font-size: 22px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
      .profile-card h2 { margin: 0 0 4px; font-size: 20px; }
      .profile-card p { margin: 0; color: var(--pvx-muted); font-size: 13px; }
      .panel { background: #fff; border: 1px solid var(--pvx-border); border-radius: 18px; padding: 24px; }
      .panel h2 { font-family: var(--pvx-font-serif); margin: 0 0 18px; font-size: 22px; }
      .sub { color: var(--pvx-muted); font-size: 14px; }
      .wish-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 18px; }
      .wish-card { border: 1px solid var(--pvx-border); border-radius: 14px; overflow: hidden; }
      .wish-card img { width: 100%; aspect-ratio: 4 / 5; object-fit: cover; }
      .w-body { padding: 12px; display: flex; flex-direction: column; gap: 6px; }
      .w-title { font-weight: 600; font-size: 14px; text-decoration: none; color: var(--pvx-ink); }
      .w-price { font-weight: 700; font-size: 15px; }
      .rm { align-self: flex-start; border: none; background: transparent; color: #dc2626; font-size: 12px; font-weight: 600; cursor: pointer; padding: 0; }
    `,
  ],
})
export class AccountPageComponent implements OnInit {
  private readonly api = inject(StorefrontApiService);
  readonly profile = signal<any>(null);
  readonly wishlist = signal<any[]>([]);

  img(p: any): string {
    return resolveProductImage(p);
  }

  ngOnInit(): void {
    this.api.getMyProfile().subscribe({ next: (p) => this.profile.set(p), error: () => {} });
    this.loadWishlist();
  }

  loadWishlist(): void {
    this.api.listWishlist().subscribe({ next: (w) => this.wishlist.set(w), error: () => {} });
  }

  removeWish(id: string): void {
    this.api.removeWishlist(id).subscribe({ next: () => this.loadWishlist() });
  }
}
