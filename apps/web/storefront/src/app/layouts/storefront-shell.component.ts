import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CustomerAuthService } from '../core/services/customer-auth.service';
import { StoreContextService } from '../core/services/store-context.service';
import { StorefrontApiService } from '../core/services/storefront-api.service';
import { StorefrontRealtimeService } from '../core/services/storefront-realtime.service';

@Component({
  selector: 'pvx-sf-shell',
  standalone: true,
  imports: [FormsModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="layout">
      <div class="promo-strip">
        <span>✨ NEW SEASON DROP · Use code <strong>WELCOME10</strong> for 10% OFF + Free Express Delivery</span>
        <a routerLink="/register-store" class="sell-cta">Launch Your Own Store &rarr;</a>
      </div>

      <header class="header">
        <div class="header-inner">
          <a routerLink="/" class="brand">
            <span class="brand-mark">P</span>
            <div class="brand-stack">
              <span class="brand-text">{{ store.branding()?.storeName || 'PIVEXA Boutique' }}</span>
              <span class="brand-tag">CURATED COMMERCE</span>
            </div>
          </a>

          <form class="search-wrap" (ngSubmit)="submitSearch()">
            <input
              type="search"
              [(ngModel)]="searchTerm"
              name="q"
              placeholder="Search linen shirts, silk kurtas, leather bags..."
              aria-label="Search products"
            />
            <button type="submit">Search</button>
          </form>

          <nav class="nav">
            <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Home</a>
            <a routerLink="/catalog" routerLinkActive="active">Shop</a>
            @if (auth.isAuthenticated()) {
              <a routerLink="/orders" routerLinkActive="active">Orders</a>
              <a routerLink="/account" routerLinkActive="active">Wishlist</a>
            }
            <a routerLink="/register-store" routerLinkActive="active" class="nav-seller">Sell on PIVEXA</a>
          </nav>

          <div class="actions">
            <a routerLink="/cart" class="bag-btn" aria-label="Shopping Bag">
              <span>Bag</span>
              @if (cartCount() > 0) {
                <span class="bag-badge">{{ cartCount() }}</span>
              }
            </a>
            @if (auth.isAuthenticated()) {
              <a routerLink="/account" class="avatar-chip" title="Account">
                {{ initials() }}
              </a>
              <button class="btn-outline" (click)="auth.logout()">Sign Out</button>
            } @else {
              <a routerLink="/auth" class="btn-solid">Sign In</a>
            }
          </div>
        </div>
      </header>

      <main class="content">
        <router-outlet />
      </main>

      <footer class="footer">
        <div class="footer-inner">
          <div class="footer-col brand-col">
            <div class="footer-brand">{{ store.branding()?.storeName || 'PIVEXA Boutique' }}</div>
            <p class="footer-desc">
              {{ store.branding()?.tagline || 'Contemporary Indian weaves, breathable handloom apparel, and handcrafted accessories delivered nationwide.' }}
            </p>
            <div class="footer-badges">
              <span>100% Authentic</span>
              <span>Secure Payments</span>
              <span>7-Day Returns</span>
            </div>
          </div>
          <div class="footer-col">
            <h4>Shop</h4>
            <a routerLink="/catalog">All Products</a>
            <a routerLink="/cart">Shopping Bag</a>
            <a routerLink="/orders">Track Order</a>
            <a routerLink="/account">Saved Wishlist</a>
          </div>
          <div class="footer-col">
            <h4>PIVEXA Platform</h4>
            <a routerLink="/register-store">Register Your Store</a>
            <a routerLink="/legal/terms">SaaS Terms of Service</a>
            <a routerLink="/legal/privacy">Privacy Policy</a>
            <a routerLink="/legal/refund">Refund &amp; Cancellation</a>
            <a routerLink="/legal/aup">Acceptable Use Policy</a>
          </div>
        </div>
        <div class="footer-bottom">
          <span>&copy; 2027 PIVEXA TECHNOLOGIES · Enterprise Multi-Tenant E-Commerce SaaS</span>
        </div>
      </footer>

      <!-- Mobile App-Style Bottom Navigation -->
      <nav class="mobile-bar" aria-label="Mobile Navigation">
        <a routerLink="/" routerLinkActive="m-active" [routerLinkActiveOptions]="{ exact: true }">
          <span class="m-ico">⌂</span><span>Home</span>
        </a>
        <a routerLink="/catalog" routerLinkActive="m-active">
          <span class="m-ico">⊞</span><span>Shop</span>
        </a>
        <a routerLink="/cart" routerLinkActive="m-active">
          <span class="m-ico">🛍</span><span>Bag @if (cartCount() > 0) { ({{ cartCount() }}) }</span>
        </a>
        <a routerLink="/orders" routerLinkActive="m-active">
          <span class="m-ico">📦</span><span>Orders</span>
        </a>
        <a [routerLink]="auth.isAuthenticated() ? '/account' : '/auth'" routerLinkActive="m-active">
          <span class="m-ico">👤</span><span>Account</span>
        </a>
      </nav>
    </div>
  `,
  styles: [
    `
      .layout { min-height: 100vh; display: flex; flex-direction: column; }
      .promo-strip {
        background: linear-gradient(90deg, #0b1120 0%, #1e293b 50%, #0b1120 100%);
        color: #e2e8f0;
        font-size: 12px;
        padding: 9px 24px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .promo-strip strong { color: #fbbf24; }
      .sell-cta { color: #93c5fd; font-weight: 700; text-decoration: none; }
      .sell-cta:hover { text-decoration: underline; }

      .header {
        position: sticky;
        top: 0;
        z-index: 50;
        background: rgba(255, 255, 255, 0.94);
        backdrop-filter: blur(14px);
        border-bottom: 1px solid var(--pvx-border);
      }
      .header-inner {
        max-width: 1320px;
        margin: 0 auto;
        padding: 12px 24px;
        display: flex;
        align-items: center;
        gap: 20px;
        flex-wrap: wrap;
      }
      .brand { display: flex; align-items: center; gap: 10px; text-decoration: none; }
      .brand-mark {
        width: 38px;
        height: 38px;
        border-radius: 12px;
        background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%);
        color: #ffffff;
        font-family: var(--pvx-font-serif);
        font-size: 20px;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.2);
      }
      .brand-stack { display: flex; flex-direction: column; line-height: 1.1; }
      .brand-text { font-family: var(--pvx-font-serif); font-size: 19px; font-weight: 700; color: var(--pvx-ink); }
      .brand-tag { font-size: 9px; font-weight: 700; letter-spacing: 0.16em; color: var(--pvx-accent); margin-top: 2px; }

      .search-wrap {
        flex: 1;
        min-width: 220px;
        max-width: 440px;
        display: flex;
        align-items: center;
        background: #f1f5f9;
        border: 1px solid transparent;
        border-radius: 999px;
        padding: 4px 6px 4px 16px;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .search-wrap:focus-within { background: #ffffff; border-color: #cbd5e1; box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.08); }
      .search-wrap input {
        flex: 1;
        border: none;
        background: transparent;
        outline: none;
        font-size: 13px;
        color: var(--pvx-ink);
        font-family: inherit;
      }
      .search-wrap button {
        border: none;
        background: var(--pvx-primary);
        color: #ffffff;
        border-radius: 999px;
        padding: 7px 14px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }

      .nav { display: flex; align-items: center; gap: 18px; }
      .nav a { text-decoration: none; color: #475569; font-size: 13.5px; font-weight: 500; }
      .nav a:hover, .nav a.active { color: var(--pvx-ink); font-weight: 700; }
      .nav a.nav-seller {
        background: #fef3c7;
        color: #92400e;
        padding: 6px 12px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 700;
      }

      .actions { display: flex; align-items: center; gap: 10px; margin-left: auto; }
      .bag-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        color: var(--pvx-ink);
        padding: 8px 14px;
        border-radius: 999px;
        font-size: 13px;
        font-weight: 600;
        text-decoration: none;
      }
      .bag-badge {
        background: #dc2626;
        color: #ffffff;
        font-size: 11px;
        font-weight: 700;
        min-width: 18px;
        height: 18px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0 5px;
      }
      .avatar-chip {
        width: 34px;
        height: 34px;
        border-radius: 999px;
        background: #1d4ed8;
        color: #ffffff;
        font-size: 12px;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        text-decoration: none;
      }
      .btn-solid {
        background: var(--pvx-primary);
        color: #ffffff;
        padding: 9px 18px;
        border-radius: 999px;
        font-size: 13px;
        font-weight: 600;
        text-decoration: none;
      }
      .btn-outline {
        background: transparent;
        border: 1px solid #cbd5e1;
        color: var(--pvx-ink);
        padding: 8px 14px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }

      .content { flex: 1; width: 100%; }

      .footer { background: #0b1120; color: #cbd5e1; margin-top: 72px; }
      .footer-inner {
        max-width: 1320px;
        margin: 0 auto;
        padding: 52px 24px 36px;
        display: grid;
        grid-template-columns: 2fr 1fr 1fr;
        gap: 36px;
      }
      .footer-brand { font-family: var(--pvx-font-serif); font-size: 22px; color: #ffffff; font-weight: 700; margin-bottom: 10px; }
      .footer-desc { margin: 0 0 16px; font-size: 13px; line-height: 1.65; max-width: 380px; color: #94a3b8; }
      .footer-badges { display: flex; gap: 8px; flex-wrap: wrap; }
      .footer-badges span {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.12);
        padding: 5px 10px;
        border-radius: 999px;
        font-size: 11px;
        color: #e2e8f0;
      }
      .footer-col { display: flex; flex-direction: column; gap: 9px; }
      .footer-col h4 { margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.1em; color: #ffffff; }
      .footer-col a { font-size: 13px; color: #94a3b8; text-decoration: none; }
      .footer-col a:hover { color: #ffffff; }
      .footer-bottom { border-top: 1px solid #1e293b; text-align: center; padding: 16px 24px; font-size: 12px; color: #64748b; }

      .mobile-bar { display: none; }
      @media (max-width: 900px) {
        .nav { display: none; }
        .search-wrap { order: 3; max-width: 100%; width: 100%; }
      }
      @media (max-width: 768px) {
        .footer-inner { grid-template-columns: 1fr; }
        .footer { padding-bottom: 68px; }
        .mobile-bar {
          position: fixed;
          bottom: 0;
          left: 0;
          right: 0;
          z-index: 60;
          background: rgba(255, 255, 255, 0.96);
          backdrop-filter: blur(12px);
          border-top: 1px solid var(--pvx-border);
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          padding: 6px 4px 8px;
        }
        .mobile-bar a {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
          text-decoration: none;
          font-size: 11px;
          font-weight: 600;
          color: #64748b;
        }
        .mobile-bar a.m-active { color: var(--pvx-primary); }
        .m-ico { font-size: 17px; line-height: 1.1; }
      }
    `,
  ],
})
export class StorefrontShellComponent implements OnInit, OnDestroy {
  readonly store = inject(StoreContextService);
  readonly auth = inject(CustomerAuthService);
  private readonly api = inject(StorefrontApiService);
  private readonly realtime = inject(StorefrontRealtimeService);
  private readonly router = inject(Router);

  searchTerm = '';
  readonly cartCount = this.api.cartCount;

  ngOnInit(): void {
    this.store.loadBranding();
    this.realtime.connect();
    if (this.auth.isAuthenticated()) {
      this.api.getCart().subscribe({ error: () => {} });
    }
  }

  ngOnDestroy(): void {
    this.realtime.disconnect();
  }

  initials(): string {
    const name = this.auth.customer()?.fullName || 'U';
    return name
      .split(' ')
      .map((s) => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  submitSearch(): void {
    void this.router.navigate(['/catalog'], {
      queryParams: this.searchTerm.trim() ? { search: this.searchTerm.trim() } : {},
    });
  }
}
