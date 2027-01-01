import { CurrencyPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Subscription } from 'rxjs';
import { CustomerAuthService } from '../../core/services/customer-auth.service';
import { StoreContextService } from '../../core/services/store-context.service';
import { StorefrontApiService } from '../../core/services/storefront-api.service';
import { StorefrontRealtimeService } from '../../core/services/storefront-realtime.service';
import { StorefrontPaginationComponent } from '../../shared/components/pagination.component';
import {
  colourHex,
  discountPercent,
  getAvailableStock,
  isProductOutOfStock,
  resolveProductImage,
  resolveStoreMediaUrl,
  uniqueProductColours,
} from '../../shared/utils/product-image.util';

@Component({
  selector: 'pvx-sf-home',
  standalone: true,
  imports: [CurrencyPipe, RouterLink, MatProgressSpinnerModule, StorefrontPaginationComponent],
  template: `
    @if (heroLayout() === 'SPLIT_EDITORIAL') {
      <section class="hero-split" [class.h-compact]="heroHeight() === 'COMPACT'" [class.h-tall]="heroHeight() === 'TALL'">
        <div class="split-inner">
          <div class="split-copy">
            <span class="hero-pill light-pill">✨ {{ heroBadge() }}</span>
            <h1>{{ heroHeadline() }}</h1>
            <p>{{ heroSubheadline() }}</p>
            <div class="hero-actions">
              <a routerLink="/catalog" class="cta-dark">{{ heroCtaText() }} &rarr;</a>
              <a routerLink="/register-store" class="cta-outline">{{ heroSecondaryCtaText() }}</a>
            </div>
            <div class="hero-metrics dark-metrics">
              <div><strong>4.9 ★</strong><span>Customer Rating</span></div>
              <div><strong>100%</strong><span>Artisan Verified</span></div>
              <div><strong>24–48h</strong><span>Express Dispatch</span></div>
            </div>
          </div>
          <div class="split-media-frame">
            @if (isVideoBanner() && activeVideoSrc()) {
              <video
                #heroVid
                [src]="activeVideoSrc()"
                [poster]="heroPosterSrc()"
                [autoplay]="heroAutoplay()"
                [loop]="heroVideoSlides().length <= 1 && heroLoop()"
                [muted]="videoMuted()"
                (ended)="onVideoEnded(heroVid)"
                playsinline
                class="frame-media"
              ></video>
              <div class="vid-controls">
                @if (heroVideoSlides().length > 1) {
                  <button type="button" (click)="stepSlide(-1)">‹</button>
                  <span class="slide-counter">{{ activeSlideIdx() + 1 }} / {{ heroVideoSlides().length }}</span>
                  <button type="button" (click)="stepSlide(1)">›</button>
                }
                <button type="button" (click)="togglePlay(heroVid)">{{ videoPaused() ? '▶' : '⏸' }}</button>
                <button type="button" (click)="toggleMute(heroVid)">{{ videoMuted() ? '🔇' : '🔊' }}</button>
              </div>
            } @else {
              <img [src]="activeImageSrc()" [alt]="heroHeadline()" class="frame-media slide-img" />
              @if (heroImageSlides().length > 1) {
                <div class="vid-controls">
                  <button type="button" (click)="stepSlide(-1)">‹</button>
                  @for (s of heroImageSlides(); track s.url + $index; let idx = $index) {
                    <button type="button" class="dot-btn" [class.active]="activeSlideIdx() === idx" (click)="goToSlide(idx)" [title]="s.title || ('Slide ' + (idx + 1))"></button>
                  }
                  <button type="button" (click)="stepSlide(1)">›</button>
                </div>
              }
            }
          </div>
        </div>
      </section>
    } @else if (heroLayout() === 'CARD_SHOWCASE') {
      <section class="hero-stage">
        <div class="stage-inner">
          <div class="stage-copy">
            <span class="hero-pill light-pill">✨ {{ heroBadge() }}</span>
            <h1>{{ heroHeadline() }}</h1>
            <p>{{ heroSubheadline() }}</p>
            <div class="hero-actions center-actions">
              <a routerLink="/catalog" class="cta-dark">{{ heroCtaText() }} &rarr;</a>
              <a routerLink="/register-store" class="cta-outline">{{ heroSecondaryCtaText() }}</a>
            </div>
          </div>
          <div class="stage-media-wrap" [class.h-compact]="heroHeight() === 'COMPACT'" [class.h-tall]="heroHeight() === 'TALL'">
            @if (isVideoBanner() && activeVideoSrc()) {
              <video
                #heroVid
                [src]="activeVideoSrc()"
                [poster]="heroPosterSrc()"
                [autoplay]="heroAutoplay()"
                [loop]="heroVideoSlides().length <= 1 && heroLoop()"
                [muted]="videoMuted()"
                (ended)="onVideoEnded(heroVid)"
                playsinline
                class="frame-media"
              ></video>
              <div class="vid-controls">
                @if (heroVideoSlides().length > 1) {
                  <button type="button" (click)="stepSlide(-1)">‹</button>
                  <span class="slide-counter">{{ activeSlideIdx() + 1 }} / {{ heroVideoSlides().length }}</span>
                  <button type="button" (click)="stepSlide(1)">›</button>
                }
                <button type="button" (click)="togglePlay(heroVid)">{{ videoPaused() ? '▶' : '⏸' }}</button>
                <button type="button" (click)="toggleMute(heroVid)">{{ videoMuted() ? '🔇' : '🔊' }}</button>
              </div>
            } @else {
              <img [src]="activeImageSrc()" [alt]="heroHeadline()" class="frame-media slide-img" />
              @if (heroImageSlides().length > 1) {
                <div class="vid-controls">
                  <button type="button" (click)="stepSlide(-1)">‹</button>
                  @for (s of heroImageSlides(); track s.url + $index; let idx = $index) {
                    <button type="button" class="dot-btn" [class.active]="activeSlideIdx() === idx" (click)="goToSlide(idx)" [title]="s.title || ('Slide ' + (idx + 1))"></button>
                  }
                  <button type="button" (click)="stepSlide(1)">›</button>
                </div>
              }
            }
          </div>
        </div>
      </section>
    } @else {
      <section class="hero" [class.h-compact]="heroHeight() === 'COMPACT'" [class.h-tall]="heroHeight() === 'TALL'">
        @if (isVideoBanner() && activeVideoSrc()) {
          <video
            #heroVid
            [src]="activeVideoSrc()"
            [poster]="heroPosterSrc()"
            [autoplay]="heroAutoplay()"
            [loop]="heroVideoSlides().length <= 1 && heroLoop()"
            [muted]="videoMuted()"
            (ended)="onVideoEnded(heroVid)"
            playsinline
            class="hero-img"
          ></video>
          <div class="vid-controls">
            @if (heroVideoSlides().length > 1) {
              <button type="button" (click)="stepSlide(-1)">‹</button>
              @for (s of heroVideoSlides(); track s.url + $index; let idx = $index) {
                <button type="button" class="dot-btn" [class.active]="activeSlideIdx() === idx" (click)="goToSlide(idx)" [title]="s.title || ('Video ' + (idx + 1))"></button>
              }
              <button type="button" (click)="stepSlide(1)">›</button>
            }
            <button type="button" (click)="togglePlay(heroVid)">{{ videoPaused() ? '▶ Play' : '⏸ Pause' }}</button>
            <button type="button" (click)="toggleMute(heroVid)">{{ videoMuted() ? '🔇 Unmute' : '🔊 Mute' }}</button>
          </div>
        } @else {
          <img [src]="activeImageSrc()" [alt]="heroHeadline()" class="hero-img slide-img" />
          @if (heroImageSlides().length > 1) {
            <div class="vid-controls">
              <button type="button" (click)="stepSlide(-1)">‹</button>
              @for (s of heroImageSlides(); track s.url + $index; let idx = $index) {
                <button type="button" class="dot-btn" [class.active]="activeSlideIdx() === idx" (click)="goToSlide(idx)" [title]="s.title || ('Slide ' + (idx + 1))"></button>
              }
              <button type="button" (click)="stepSlide(1)">›</button>
            </div>
          }
        }
        <div class="hero-overlay" [style.opacity]="heroOverlayOpacity()"></div>
        <div class="hero-inner" [class.no-pick]="!showEditorPick() || products().length === 0">
          <div class="hero-copy">
            <span class="hero-pill">✨ {{ heroBadge() }}</span>
            <h1>{{ heroHeadline() }}</h1>
            <p>{{ heroSubheadline() }}</p>
            <div class="hero-actions">
              <a routerLink="/catalog" class="cta-primary">{{ heroCtaText() }} &rarr;</a>
              <a routerLink="/register-store" class="cta-glass">{{ heroSecondaryCtaText() }}</a>
            </div>
            <div class="hero-metrics">
              <div><strong>4.9 ★</strong><span>Customer Rating</span></div>
              <div><strong>100%</strong><span>Artisan Verified</span></div>
              <div><strong>24–48h</strong><span>Express Dispatch</span></div>
            </div>
          </div>

          @if (showEditorPick() && products().length > 0) {
            <a [routerLink]="['/product', products()[0].slug]" class="hero-spotlight">
              <img [src]="productImage(products()[0])" [alt]="products()[0].name" />
              <div class="spot-info">
                <span class="spot-tag">EDITOR'S PICK</span>
                <strong>{{ products()[0].name }}</strong>
                <span class="spot-price">
                  {{ (products()[0].discountPrice ?? products()[0].sellingPrice) | currency: currency() : 'symbol' : '1.0-0' }}
                </span>
              </div>
            </a>
          }
        </div>
      </section>
    }

    <section class="trust-strip">
      <div class="trust-inner">
        <div class="trust-item"><span class="t-ico">✦</span><div><strong>Curated Handloom</strong><span>Small-batch natural textiles</span></div></div>
        <div class="trust-item"><span class="t-ico">⚡</span><div><strong>Express Delivery</strong><span>Free shipping across India</span></div></div>
        <div class="trust-item"><span class="t-ico">↺</span><div><strong>7-Day Easy Returns</strong><span>Instant exchanges &amp; refunds</span></div></div>
        <div class="trust-item"><span class="t-ico">🔒</span><div><strong>100% Protected Checkout</strong><span>UPI, Cards &amp; Cash on Delivery</span></div></div>
      </div>
    </section>

    <div class="container">
      @if (toast()) {
        <div class="toast">{{ toast() }}</div>
      }

      @if (categories().length > 0) {
        <section class="section">
          <div class="section-head">
            <div>
              <span class="eyebrow">SHOP BY DEPARTMENT</span>
              <h2>Curated Collections</h2>
            </div>
            <a routerLink="/catalog" class="view-all">View All Departments &rarr;</a>
          </div>
          <div class="bento-grid">
            @for (c of categories(); track c.id; let idx = $index) {
              <a [routerLink]="['/catalog']" [queryParams]="{ categoryId: c.id }" class="bento-card">
                <img [src]="categoryBackdrop(c.name, idx)" [alt]="c.name" loading="lazy" />
                <div class="bento-overlay"></div>
                <div class="bento-content">
                  <span class="bento-count">{{ c._count?.products ?? 0 }} Styles</span>
                  <h3>{{ c.name }}</h3>
                  <p>{{ c.description || 'Explore signature silhouettes & artisanal pieces.' }}</p>
                  <span class="bento-cta">Shop Collection &rarr;</span>
                </div>
              </a>
            }
          </div>
        </section>
      }

      <section class="section">
        <div class="section-head">
          <div>
            <span class="eyebrow">TRENDING NOW</span>
            <h2>Featured Arrivals</h2>
          </div>
          <a routerLink="/catalog" class="view-all">Browse Full Catalog &rarr;</a>
        </div>

        @if (loading()) {
          <div class="state"><mat-spinner diameter="28" /><span>Loading latest arrivals...</span></div>
        } @else if (products().length === 0) {
          <div class="empty-box">No products published yet.</div>
        } @else {
          <div class="prod-grid">
            @for (p of products(); track p.id) {
              <article class="prod-card" [class.out-of-stock]="outOfStock(p)">
                <div class="img-wrap">
                  <a [routerLink]="['/product', p.slug]" class="img-link">
                    <img [src]="productImage(p)" [alt]="p.name" loading="lazy" />
                  </a>
                  @if (outOfStock(p)) {
                    <span class="oos-badge">OUT OF STOCK</span>
                  } @else if (savings(p) > 0) {
                    <span class="sale-badge">-{{ savings(p) }}%</span>
                  }
                  <button type="button" class="wish-fab" (click)="saveWish(p)" title="Save to Wishlist">♡</button>
                  <button
                    type="button"
                    class="hover-bag"
                    [disabled]="outOfStock(p) || remainingForBag(p) <= 0"
                    (click)="quickAdd(p)"
                  >
                    @if (outOfStock(p)) {
                      Out of Stock
                    } @else if (remainingForBag(p) <= 0) {
                      Max in Bag ({{ inBag(p) }})
                    } @else if (inBag(p) > 0) {
                      + Add Another ({{ inBag(p) }} in Bag)
                    } @else {
                      + Quick Add to Bag
                    }
                  </button>
                </div>
                <div class="prod-body">
                  <div class="prod-meta-row">
                    <span class="prod-cat">{{ p.category?.name || 'Collection' }}</span>
                    @if (outOfStock(p)) {
                      <span class="stock-tag oos">Out of Stock</span>
                    } @else if (remainingForBag(p) <= 0) {
                      <span class="stock-tag low">{{ inBag(p) }} in Bag · 0 left</span>
                    } @else if (remainingForBag(p) <= 5) {
                      <span class="stock-tag low">Only {{ remainingForBag(p) }} left</span>
                    } @else {
                      <span class="stock-tag in">{{ remainingForBag(p) }} in Stock</span>
                    }
                  </div>
                  <a [routerLink]="['/product', p.slug]" class="prod-title">{{ p.name }}</a>
                  @if (colours(p).length > 0) {
                    <div class="swatch-strip">
                      @for (col of colours(p); track col) {
                        <span class="swatch-mini" [style.background]="swatch(col)" [title]="col"></span>
                      }
                      <span class="swatch-lbl">{{ colours(p).length }} {{ colours(p).length === 1 ? 'Colour' : 'Colours' }}</span>
                    </div>
                  }
                  <div class="price-row">
                    <span class="price-now">
                      {{ (p.discountPrice ?? p.sellingPrice) | currency: currency() : 'symbol' : '1.0-0' }}
                    </span>
                    @if (p.discountPrice && p.discountPrice < p.sellingPrice) {
                      <span class="price-mrp">{{ p.sellingPrice | currency: currency() : 'symbol' : '1.0-0' }}</span>
                      <span class="save-txt">Save {{ savings(p) }}%</span>
                    }
                  </div>
                </div>
              </article>
            }
          </div>

          <pvx-sf-pagination
            label="products"
            [page]="page()"
            [limit]="limit()"
            [total]="totalProducts()"
            [totalPages]="totalPages()"
            (pageChange)="onPageChange($event)"
            (limitChange)="onLimitChange($event)"
          />
        }
      </section>

      <section class="seller-banner">
        <div class="seller-copy">
          <span class="eyebrow light">PIVEXA MULTI-TENANT COMMERCE ENGINE</span>
          <h2>Launch Your Own High-Converting Online Store</h2>
          <p>
            Every brand gets its own isolated store domain, real-time inventory protection, direct customer
            payment gateways, printable QR labels, and Android/iOS shopping app powered by PIVEXA.
          </p>
        </div>
        <div class="seller-actions">
          <a routerLink="/register-store" class="cta-primary">Start Free 14-Day Trial &rarr;</a>
          <a href="http://localhost:4201/login" target="_blank" rel="noopener" class="cta-glass">Merchant Dashboard</a>
        </div>
      </section>
    </div>
  `,
  styles: [
    `
      .hero { position: relative; min-height: 540px; display: flex; align-items: center; overflow: hidden; background: #0b1120; }
      .hero.h-compact { min-height: 420px; }
      .hero.h-tall { min-height: 660px; }
      .hero-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
      .hero-overlay { position: absolute; inset: 0; background: #0b1120; }
      .hero-inner.no-pick { grid-template-columns: 1fr; }
      .vid-controls { position: absolute; right: 20px; bottom: 18px; z-index: 5; display: flex; align-items: center; gap: 7px; }
      .vid-controls button { background: rgba(11, 17, 32, 0.72); backdrop-filter: blur(8px); color: #fff; border: 1px solid rgba(255,255,255,0.3); border-radius: 999px; padding: 6px 12px; font-size: 12px; font-weight: 700; cursor: pointer; }
      .vid-controls .dot-btn { width: 10px; height: 10px; padding: 0; border-radius: 999px; background: rgba(255,255,255,0.45); border: none; }
      .vid-controls .dot-btn.active { width: 24px; background: #ffffff; }
      .slide-counter { color: #fff; font-size: 11.5px; font-weight: 800; background: rgba(11,17,32,0.72); padding: 5px 10px; border-radius: 999px; }
      .slide-img { transition: opacity 0.45s ease; }
      .hero-split { background: #f8fafc; border-bottom: 1px solid var(--pvx-border); padding: 48px 24px; }
      .hero-split.h-compact { padding: 28px 24px; }
      .hero-split.h-tall { padding: 68px 24px; }
      .split-inner { max-width: 1320px; margin: 0 auto; display: grid; grid-template-columns: 1.05fr 0.95fr; gap: 40px; align-items: center; }
      .split-copy h1, .stage-copy h1 { font-family: var(--pvx-font-serif); font-size: clamp(34px, 4.2vw, 54px); line-height: 1.08; margin: 0 0 16px; color: var(--pvx-ink); }
      .split-copy p, .stage-copy p { font-size: 15.5px; line-height: 1.65; color: var(--pvx-muted); margin: 0 0 26px; }
      .light-pill { background: #fef3c7 !important; color: #92400e !important; border-color: #fde68a !important; }
      .cta-dark { background: var(--pvx-primary); color: #fff; padding: 13px 26px; border-radius: 999px; font-size: 14px; font-weight: 700; text-decoration: none; }
      .cta-outline { border: 1px solid #cbd5e1; color: var(--pvx-ink); background: #fff; padding: 13px 24px; border-radius: 999px; font-size: 14px; font-weight: 600; text-decoration: none; }
      .dark-metrics { border-top-color: #e2e8f0 !important; }
      .dark-metrics strong { color: var(--pvx-ink) !important; }
      .split-media-frame { position: relative; border-radius: 24px; overflow: hidden; aspect-ratio: 4 / 3; background: #0b1120; box-shadow: 0 24px 48px rgba(15, 23, 42, 0.16); }
      .frame-media { width: 100%; height: 100%; object-fit: cover; display: block; }
      .hero-stage { background: #fafaf9; border-bottom: 1px solid var(--pvx-border); padding: 48px 24px 52px; }
      .stage-inner { max-width: 1240px; margin: 0 auto; display: flex; flex-direction: column; gap: 26px; }
      .stage-copy { text-align: center; max-width: 760px; margin: 0 auto; }
      .center-actions { justify-content: center; margin-bottom: 0 !important; }
      .stage-media-wrap { position: relative; border-radius: 24px; overflow: hidden; height: 480px; background: #0b1120; box-shadow: 0 24px 54px rgba(15, 23, 42, 0.18); }
      .stage-media-wrap.h-compact { height: 360px; }
      .stage-media-wrap.h-tall { height: 580px; }
      .hero-inner {
        position: relative;
        z-index: 2;
        max-width: 1320px;
        width: 100%;
        margin: 0 auto;
        padding: 56px 24px;
        display: grid;
        grid-template-columns: 1.35fr 0.65fr;
        gap: 36px;
        align-items: center;
      }
      .hero-copy { color: #ffffff; }
      .hero-pill {
        display: inline-block;
        background: rgba(251, 191, 36, 0.16);
        border: 1px solid rgba(251, 191, 36, 0.45);
        color: #fde68a;
        padding: 6px 14px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.12em;
        margin-bottom: 18px;
      }
      .hero-copy h1 {
        font-family: var(--pvx-font-serif);
        font-size: clamp(36px, 4.8vw, 58px);
        line-height: 1.06;
        margin: 0 0 18px;
        letter-spacing: -0.02em;
      }
      .hero-copy p { font-size: 16px; line-height: 1.65; color: #cbd5e1; max-width: 540px; margin: 0 0 28px; }
      .hero-actions { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 32px; }
      .cta-primary {
        background: #ffffff;
        color: #0b1120;
        padding: 14px 28px;
        border-radius: 999px;
        font-size: 14px;
        font-weight: 700;
        text-decoration: none;
        transition: transform 0.2s ease, box-shadow 0.2s ease;
      }
      .cta-primary:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(0, 0, 0, 0.3); }
      .cta-glass {
        background: rgba(255, 255, 255, 0.1);
        backdrop-filter: blur(8px);
        border: 1px solid rgba(255, 255, 255, 0.35);
        color: #ffffff;
        padding: 13px 24px;
        border-radius: 999px;
        font-size: 14px;
        font-weight: 600;
        text-decoration: none;
      }
      .cta-glass:hover { background: rgba(255, 255, 255, 0.2); }
      .hero-metrics { display: flex; gap: 32px; flex-wrap: wrap; border-top: 1px solid rgba(255, 255, 255, 0.15); padding-top: 20px; }
      .hero-metrics strong { display: block; font-size: 20px; color: #ffffff; }
      .hero-metrics span { font-size: 12px; color: #94a3b8; }

      .hero-spotlight {
        background: rgba(255, 255, 255, 0.96);
        border-radius: 20px;
        overflow: hidden;
        text-decoration: none;
        color: var(--pvx-ink);
        box-shadow: 0 24px 48px rgba(0, 0, 0, 0.35);
        transition: transform 0.25s ease;
        max-width: 310px;
        justify-self: end;
      }
      .hero-spotlight:hover { transform: translateY(-6px); }
      .hero-spotlight img { width: 100%; aspect-ratio: 4 / 4.4; object-fit: cover; }
      .spot-info { padding: 14px 18px 16px; display: flex; flex-direction: column; gap: 4px; }
      .spot-tag { font-size: 10px; font-weight: 800; letter-spacing: 0.14em; color: var(--pvx-accent); }
      .spot-info strong { font-size: 15px; line-height: 1.3; }
      .spot-price { font-size: 16px; font-weight: 700; color: var(--pvx-primary); }

      .trust-strip { background: #ffffff; border-bottom: 1px solid var(--pvx-border); }
      .trust-inner {
        max-width: 1320px;
        margin: 0 auto;
        padding: 20px 24px;
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 16px;
      }
      .trust-item { display: flex; align-items: center; gap: 12px; }
      .t-ico {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        background: #f8fafc;
        border: 1px solid var(--pvx-border);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
      }
      .trust-item strong { display: block; font-size: 13.5px; color: var(--pvx-ink); }
      .trust-item span { font-size: 12px; color: var(--pvx-muted); }

      .container { max-width: 1320px; margin: 0 auto; padding: 44px 24px 0; }
      .toast {
        position: fixed;
        bottom: 24px;
        right: 24px;
        z-index: 80;
        background: #0f172a;
        color: #ffffff;
        padding: 13px 20px;
        border-radius: 12px;
        font-size: 13px;
        font-weight: 600;
        box-shadow: 0 16px 32px rgba(15, 23, 42, 0.3);
      }

      .section { margin-bottom: 60px; }
      .section-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 24px; }
      .eyebrow { display: block; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pvx-accent); margin-bottom: 4px; }
      .eyebrow.light { color: #93c5fd; }
      .section-head h2 { font-family: var(--pvx-font-serif); font-size: 30px; margin: 0; }
      .view-all { font-size: 13px; font-weight: 700; color: var(--pvx-primary); text-decoration: none; }
      .view-all:hover { text-decoration: underline; }

      .bento-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; }
      .bento-card {
        position: relative;
        min-height: 290px;
        border-radius: 20px;
        overflow: hidden;
        text-decoration: none;
        display: flex;
        align-items: flex-end;
      }
      .bento-card img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform 0.4s ease; }
      .bento-card:hover img { transform: scale(1.06); }
      .bento-overlay {
        position: absolute;
        inset: 0;
        background: linear-gradient(180deg, rgba(15, 23, 42, 0.08) 25%, rgba(15, 23, 42, 0.86) 100%);
      }
      .bento-content { position: relative; z-index: 2; padding: 24px; color: #ffffff; width: 100%; }
      .bento-count {
        display: inline-block;
        background: rgba(255, 255, 255, 0.18);
        backdrop-filter: blur(6px);
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        margin-bottom: 8px;
      }
      .bento-content h3 { font-family: var(--pvx-font-serif); font-size: 24px; margin: 0 0 6px; }
      .bento-content p { margin: 0 0 12px; font-size: 13px; color: #e2e8f0; }
      .bento-cta { font-size: 13px; font-weight: 700; color: #fde68a; }

      .prod-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 24px; }
      .prod-card {
        background: #ffffff;
        border: 1px solid var(--pvx-border);
        border-radius: 18px;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        transition: transform 0.22s ease, box-shadow 0.22s ease;
      }
      .prod-card:hover { transform: translateY(-6px); box-shadow: 0 20px 40px rgba(15, 23, 42, 0.1); }
      .img-wrap { position: relative; aspect-ratio: 4 / 5; background: #f5f3ef; overflow: hidden; }
      .img-link { display: block; width: 100%; height: 100%; }
      .img-wrap img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.4s ease; }
      .prod-card:hover .img-wrap img { transform: scale(1.05); }
      .sale-badge {
        position: absolute;
        top: 12px;
        left: 12px;
        background: #dc2626;
        color: #ffffff;
        font-size: 11px;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 999px;
      }
      .oos-badge {
        position: absolute;
        top: 12px;
        left: 12px;
        background: rgba(15, 23, 42, 0.92);
        color: #ffffff;
        font-size: 10.5px;
        font-weight: 800;
        letter-spacing: 0.08em;
        padding: 5px 10px;
        border-radius: 999px;
      }
      .prod-card.out-of-stock .img-wrap img { filter: grayscale(0.55); opacity: 0.72; }
      .hover-bag:disabled { background: #64748b; cursor: not-allowed; opacity: 0.92; transform: translateY(0); }
      .stock-tag { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; }
      .stock-tag.in { background: #ecfdf5; color: #047857; }
      .stock-tag.low { background: #fef3c7; color: #b45309; }
      .stock-tag.oos { background: #fee2e2; color: #b91c1c; }
      .wish-fab {
        position: absolute;
        top: 12px;
        right: 12px;
        width: 36px;
        height: 36px;
        border-radius: 999px;
        border: none;
        background: rgba(255, 255, 255, 0.92);
        color: #0f172a;
        font-size: 18px;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
      }
      .wish-fab:hover { background: #dc2626; color: #ffffff; }
      .hover-bag {
        position: absolute;
        left: 12px;
        right: 12px;
        bottom: 12px;
        background: rgba(15, 23, 42, 0.92);
        color: #ffffff;
        border: none;
        border-radius: 12px;
        padding: 11px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        opacity: 0;
        transform: translateY(8px);
        transition: opacity 0.2s ease, transform 0.2s ease;
      }
      .prod-card:hover .hover-bag { opacity: 1; transform: translateY(0); }

      .prod-body { padding: 16px 18px 20px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
      .prod-meta-row { display: flex; justify-content: space-between; align-items: center; }
      .prod-cat { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--pvx-muted); }
      .rating { font-size: 12px; font-weight: 700; color: #d97706; }
      .prod-title { font-size: 16px; font-weight: 600; color: var(--pvx-ink); text-decoration: none; line-height: 1.35; }
      .prod-title:hover { color: var(--pvx-secondary); }
      .swatch-strip { display: flex; align-items: center; gap: 5px; margin-top: 2px; }
      .swatch-mini { width: 12px; height: 12px; border-radius: 50%; border: 1px solid rgba(15, 23, 42, 0.25); display: inline-block; }
      .swatch-lbl { font-size: 11px; color: #64748b; }
      .price-row { display: flex; align-items: baseline; gap: 8px; margin-top: 4px; }
      .price-now { font-size: 18px; font-weight: 800; color: var(--pvx-ink); }
      .price-mrp { font-size: 13px; color: #94a3b8; text-decoration: line-through; }
      .save-txt { font-size: 11px; font-weight: 700; color: #16a34a; }

      .seller-banner {
        background: linear-gradient(125deg, #0b1120 0%, #1e3a8a 60%, #1d4ed8 100%);
        color: #ffffff;
        border-radius: 24px;
        padding: 44px 40px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 28px;
        flex-wrap: wrap;
        box-shadow: 0 24px 48px rgba(15, 23, 42, 0.16);
      }
      .seller-copy { max-width: 620px; }
      .seller-copy h2 { font-family: var(--pvx-font-serif); font-size: 30px; margin: 6px 0 12px; }
      .seller-copy p { margin: 0; font-size: 14.5px; line-height: 1.65; color: #dbeafe; }
      .seller-actions { display: flex; gap: 12px; flex-wrap: wrap; }
      .state { display: flex; align-items: center; gap: 12px; padding: 24px 0; }
      .empty-box { padding: 36px; background: #ffffff; border-radius: 16px; border: 1px solid var(--pvx-border); color: var(--pvx-muted); }

      @media (max-width: 960px) {
        .hero-inner, .split-inner { grid-template-columns: 1fr; }
        .hero-spotlight { display: none; }
        .stage-media-wrap { height: 300px; }
        .bento-grid { grid-template-columns: 1fr; }
        .hover-bag { opacity: 1; transform: translateY(0); }
      }
    `,
  ],
})
export class HomePageComponent implements OnInit, OnDestroy {
  readonly store = inject(StoreContextService);
  private readonly auth = inject(CustomerAuthService);
  private readonly api = inject(StorefrontApiService);
  private readonly realtime = inject(StorefrontRealtimeService);
  private readonly router = inject(Router);
  private stockSub?: Subscription;
  private settingsSub?: Subscription;
  private slideTimer: ReturnType<typeof setInterval> | null = null;

  readonly loading = signal(true);
  readonly categories = signal<any[]>([]);
  readonly products = signal<any[]>([]);
  readonly page = signal(1);
  readonly limit = signal(12);
  readonly totalProducts = signal(0);
  readonly totalPages = signal(1);
  readonly toast = signal<string | null>(null);
  readonly videoMuted = signal(true);
  readonly videoPaused = signal(false);
  readonly activeSlideIdx = signal(0);

  private readonly bannerCfg = computed(() => this.store.branding()?.bannerConfigJson || {});
  readonly heroLayout = computed(() => this.bannerCfg().layout || 'CINEMATIC_FULL');
  readonly heroHeight = computed(() => this.bannerCfg().height || 'STANDARD');
  readonly isVideoBanner = computed(() => this.bannerCfg().mediaType === 'VIDEO');

  readonly heroVideoSlides = computed(() => {
    const cfg = this.bannerCfg();
    const list = Array.isArray(cfg.videoSlides) && cfg.videoSlides.length > 0
      ? cfg.videoSlides.slice(0, 5)
      : cfg.videoUrl
        ? [{ url: cfg.videoUrl, title: 'Video 1' }]
        : [];
    return list
      .map((s) => ({ ...s, resolvedUrl: resolveStoreMediaUrl(s.url) }))
      .filter((s) => !!s.resolvedUrl);
  });

  readonly heroImageSlides = computed(() => {
    const cfg = this.bannerCfg();
    const list = Array.isArray(cfg.imageSlides) && cfg.imageSlides.length > 0
      ? cfg.imageSlides.slice(0, 5)
      : cfg.imageUrl
        ? [{ url: cfg.imageUrl, title: 'Slide 1' }]
        : [];
    return list
      .map((s) => ({ ...s, resolvedUrl: resolveStoreMediaUrl(s.url) }))
      .filter((s) => !!s.resolvedUrl);
  });

  readonly activeVideoSrc = computed(() => {
    const list = this.heroVideoSlides();
    if (list.length === 0) return null;
    return list[this.activeSlideIdx() % list.length]?.resolvedUrl || null;
  });

  readonly activeImageSrc = computed(() => {
    const list = this.heroImageSlides();
    if (list.length === 0) return '/images/hero-banner.jpg';
    return list[this.activeSlideIdx() % list.length]?.resolvedUrl || '/images/hero-banner.jpg';
  });

  readonly heroPosterSrc = computed(() => resolveStoreMediaUrl(this.bannerCfg().videoPosterUrl) || '/images/hero-banner.jpg');
  readonly heroBadge = computed(() => this.bannerCfg().badge || 'NEW SEASON · HANDCRAFTED COLLECTION');
  readonly heroHeadline = computed(() => this.bannerCfg().headline || 'Elevated Everyday Craft, Delivered Direct.');
  readonly heroSubheadline = computed(
    () =>
      this.bannerCfg().subheadline ||
      this.store.branding()?.tagline ||
      'Discover breathable handloom linen, royal Banarasi silk weaves, and vegetable-tanned leather essentials crafted for timeless wardrobes.',
  );
  readonly heroCtaText = computed(() => this.bannerCfg().ctaText || 'Shop Collection');
  readonly heroSecondaryCtaText = computed(() => this.bannerCfg().secondaryCtaText || 'Open Your Own Store');
  readonly heroOverlayOpacity = computed(() => this.bannerCfg().overlayOpacity ?? 0.55);
  readonly heroAutoplay = computed(() => this.bannerCfg().autoplay !== false);
  readonly heroLoop = computed(() => this.bannerCfg().loop !== false);
  readonly showEditorPick = computed(() => this.bannerCfg().showEditorPick !== false);

  constructor() {
    effect(() => {
      this.clearSlideTimer();
      const isVid = this.isVideoBanner();
      const imgSlides = this.heroImageSlides();
      const autoSlide = this.bannerCfg().imageAutoSlide !== false;
      const intervalSec = Math.max(2, Number(this.bannerCfg().imageSlideIntervalSec) || 5);
      if (!isVid && autoSlide && imgSlides.length > 1) {
        this.slideTimer = setInterval(() => {
          this.activeSlideIdx.set((this.activeSlideIdx() + 1) % imgSlides.length);
        }, intervalSec * 1000);
      }
    });
  }

  private clearSlideTimer(): void {
    if (this.slideTimer) {
      clearInterval(this.slideTimer);
      this.slideTimer = null;
    }
  }

  stepSlide(delta: -1 | 1): void {
    const count = this.isVideoBanner() ? this.heroVideoSlides().length : this.heroImageSlides().length;
    if (count <= 1) return;
    this.activeSlideIdx.set((this.activeSlideIdx() + delta + count) % count);
  }

  goToSlide(idx: number): void {
    this.activeSlideIdx.set(idx);
  }

  onVideoEnded(vid: HTMLVideoElement): void {
    const list = this.heroVideoSlides();
    if (list.length > 1 && this.bannerCfg().videoAutoAdvance !== false) {
      this.activeSlideIdx.set((this.activeSlideIdx() + 1) % list.length);
      setTimeout(() => {
        if (!this.videoPaused()) void vid.play().catch(() => {});
      }, 50);
    } else if (this.heroLoop()) {
      vid.currentTime = 0;
      void vid.play().catch(() => {});
    }
  }

  togglePlay(vid: HTMLVideoElement): void {
    if (vid.paused) {
      void vid.play();
      this.videoPaused.set(false);
    } else {
      vid.pause();
      this.videoPaused.set(true);
    }
  }

  toggleMute(vid: HTMLVideoElement): void {
    const next = !this.videoMuted();
    this.videoMuted.set(next);
    vid.muted = next;
  }

  currency(): string {
    return this.store.branding()?.currency || 'INR';
  }
  productImage(p: any): string {
    return resolveProductImage(p);
  }
  savings(p: any): number {
    return discountPercent(p.sellingPrice, p.discountPrice);
  }
  colours(p: any): string[] {
    return uniqueProductColours(p);
  }
  swatch(c?: string): string {
    return colourHex(c);
  }
  stockCount(p: any): number {
    return getAvailableStock(p);
  }
  inBag(p: any): number {
    return this.api.qtyInCart(p.id);
  }
  remainingForBag(p: any): number {
    return Math.max(0, getAvailableStock(p) - this.api.qtyInCart(p.id));
  }
  outOfStock(p: any): boolean {
    return isProductOutOfStock(p);
  }
  categoryBackdrop(name: string, idx: number): string {
    const lower = (name || '').toLowerCase();
    if (lower.includes('ethnic')) return '/images/PVX-ANA-004.jpg';
    if (lower.includes('men')) return '/images/PVX-LIN-001.jpg';
    if (lower.includes('access')) return '/images/PVX-BAG-005.jpg';
    const fallbacks = ['/images/PVX-KUR-002.jpg', '/images/PVX-DEN-003.jpg', '/images/PVX-STO-006.jpg'];
    return fallbacks[idx % fallbacks.length];
  }

  ngOnInit(): void {
    this.api.listCategories().subscribe({ next: (c) => this.categories.set(c), error: () => {} });
    this.loadProducts();
    this.stockSub = this.realtime.stockUpdated$.subscribe(() => this.loadProducts());
    this.settingsSub = this.realtime.storeSettingsUpdated$.subscribe(() => {
      this.store.loadBranding();
    });
  }

  ngOnDestroy(): void {
    this.clearSlideTimer();
    this.stockSub?.unsubscribe();
    this.settingsSub?.unsubscribe();
  }

  onPageChange(nextPage: number): void {
    this.page.set(nextPage);
    this.loadProducts();
  }

  onLimitChange(nextLimit: number): void {
    this.limit.set(nextLimit);
    this.page.set(1);
    this.loadProducts();
  }

  private loadProducts(): void {
    this.api.listProducts({ page: this.page(), limit: this.limit() }).subscribe({
      next: (r) => {
        this.products.set(r.items);
        this.totalProducts.set(r.total);
        this.totalPages.set(r.totalPages);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  quickAdd(product: any): void {
    if (this.outOfStock(product)) {
      this.showToast(`"${product.name}" is currently out of stock`);
      return;
    }
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth']);
      return;
    }
    const inStockVariant = product.variants?.find((v: any) => getAvailableStock(product, v.id) > 0);
    const defaultVariantId = inStockVariant?.id ?? product.variants?.[0]?.id ?? null;
    this.api.addToCart(product.id, 1, defaultVariantId).subscribe({
      next: () => this.showToast(`Added "${product.name}" to your bag`),
      error: (err) => this.showToast(err?.error?.error?.message || 'Unable to add item to your bag'),
    });
  }

  saveWish(product: any): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth']);
      return;
    }
    this.api.addWishlist(product.id).subscribe({
      next: () => this.showToast(`Saved "${product.name}" to your wishlist`),
      error: () => this.showToast('Unable to save item right now'),
    });
  }

  private showToast(msg: string): void {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(null), 2800);
  }
}
