import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpEventType } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { PivexaModalService } from '../../shared/components/pivexa-modal.service';
import { prepareImageForUpload, resolveAssetUrl } from '../../shared/utils/media.util';

export type HeroMediaType = 'IMAGE' | 'VIDEO';
export type HeroLayoutType = 'CINEMATIC_FULL' | 'SPLIT_EDITORIAL' | 'CARD_SHOWCASE';
export type HeroHeightType = 'COMPACT' | 'STANDARD' | 'TALL';

export interface BannerMediaSlide {
  url: string;
  title?: string;
  posterUrl?: string;
}

export interface StoreBannerConfig {
  mediaType: HeroMediaType;
  layout: HeroLayoutType;
  height: HeroHeightType;
  videoUrl: string;
  videoPosterUrl: string;
  videoSlides: BannerMediaSlide[];
  videoAutoAdvance: boolean;
  imageUrl: string;
  imageSlides: BannerMediaSlide[];
  imageAutoSlide: boolean;
  imageSlideIntervalSec: number;
  badge: string;
  headline: string;
  subheadline: string;
  ctaText: string;
  secondaryCtaText: string;
  overlayOpacity: number;
  autoplay: boolean;
  loop: boolean;
  muted: boolean;
  showEditorPick: boolean;
}

const DEFAULT_BANNER: StoreBannerConfig = {
  mediaType: 'IMAGE',
  layout: 'CINEMATIC_FULL',
  height: 'STANDARD',
  videoUrl: '',
  videoPosterUrl: '',
  videoSlides: [],
  videoAutoAdvance: true,
  imageUrl: '',
  imageSlides: [],
  imageAutoSlide: true,
  imageSlideIntervalSec: 5,
  badge: 'NEW SEASON · HANDCRAFTED COLLECTION',
  headline: 'Elevated Everyday Craft, Delivered Direct.',
  subheadline: '',
  ctaText: 'Shop Collection',
  secondaryCtaText: 'Explore Catalog',
  overlayOpacity: 0.55,
  autoplay: true,
  loop: true,
  muted: true,
  showEditorPick: true,
};

@Component({
  selector: 'pvx-ta-settings',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  template: `
    <div class="head">
      <span class="eyebrow">STOREFRONT STUDIO &amp; CONFIGURATION</span>
      <h1>Store Settings, Hero Banner Studio &amp; Payments</h1>
      <p>Customize your live website hero with dynamic Video or Image banners, selectable page layouts, branding, and direct payment gateways.</p>
    </div>

    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }

    <!-- HERO BANNER & STOREFRONT LAYOUT STUDIO -->
    <mat-card class="panel studio-panel">
      <div class="studio-head">
        <div>
          <span class="eyebrow">DYNAMIC STOREFRONT DESIGNER</span>
          <h2>Hero Banner Studio (Video &amp; Image + Structured Layouts)</h2>
          <p class="hint">Upload a dynamic tenant video (MP4/WebM) or custom banner image and choose how your storefront hero is structured. Changes push live to your website immediately.</p>
        </div>
        <button mat-flat-button color="primary" type="button" [disabled]="savingBanner()" (click)="saveSettings()">
          {{ savingBanner() ? 'Publishing...' : 'Save & Publish to Storefront' }}
        </button>
      </div>

      <!-- 1. Media Type Toggle -->
      <div class="studio-section">
        <label class="sec-lbl">1. Choose Hero Banner Mode</label>
        <div class="mode-grid">
          <button
            type="button"
            class="choice-card"
            [class.active]="banner.mediaType === 'VIDEO'"
            (click)="banner.mediaType = 'VIDEO'"
          >
            <span class="choice-tag">DYNAMIC MOTION</span>
            <strong>Video Banner (MP4 / WebM)</strong>
            <span>Upload a looping fashion reel, product showcase, or boutique tour video.</span>
          </button>
          <button
            type="button"
            class="choice-card"
            [class.active]="banner.mediaType === 'IMAGE'"
            (click)="banner.mediaType = 'IMAGE'"
          >
            <span class="choice-tag">EDITORIAL STILL</span>
            <strong>Image Banner (JPG / PNG / WEBP / AVIF)</strong>
            <span>Upload a crisp editorial lookbook photograph or seasonal campaign visual.</span>
          </button>
        </div>
      </div>

      <!-- 2. Layout Structure Selector -->
      <div class="studio-section">
        <label class="sec-lbl">2. Choose Storefront Hero Structure</label>
        <div class="layout-grid">
          <button
            type="button"
            class="layout-card"
            [class.active]="banner.layout === 'CINEMATIC_FULL'"
            (click)="banner.layout = 'CINEMATIC_FULL'"
          >
            <div class="wire wire-full">
              <div class="w-text"><span></span><span></span></div>
              <div class="w-card"></div>
            </div>
            <strong>Cinematic Fullscreen</strong>
            <span>Edge-to-edge full-bleed {{ banner.mediaType === 'VIDEO' ? 'video' : 'image' }} backdrop with dark gradient &amp; overlay headline.</span>
          </button>

          <button
            type="button"
            class="layout-card"
            [class.active]="banner.layout === 'SPLIT_EDITORIAL'"
            (click)="banner.layout = 'SPLIT_EDITORIAL'"
          >
            <div class="wire wire-split">
              <div class="w-left"><span></span><span></span></div>
              <div class="w-media"></div>
            </div>
            <strong>Split Editorial (50 / 50)</strong>
            <span>Clean luxury typography on the left paired with a framed {{ banner.mediaType === 'VIDEO' ? 'video reel' : 'banner photo' }} on the right.</span>
          </button>

          <button
            type="button"
            class="layout-card"
            [class.active]="banner.layout === 'CARD_SHOWCASE'"
            (click)="banner.layout = 'CARD_SHOWCASE'"
          >
            <div class="wire wire-stage">
              <div class="w-top"><span></span></div>
              <div class="w-stage-media"></div>
            </div>
            <strong>Architectural Stage</strong>
            <span>Centered campaign headline above a wide cinema-framed {{ banner.mediaType === 'VIDEO' ? 'video player' : 'campaign canvas' }}.</span>
          </button>
        </div>
      </div>

      <!-- 3. Dynamic Multi-Media Upload (Up to 5 Videos or 5 Auto-Sliding Images) -->
      <div class="studio-section">
        <label class="sec-lbl">
          3. {{
            banner.mediaType === 'VIDEO'
              ? 'Attach Banner Videos (Up to 5 Videos — ' + banner.videoSlides.length + ' / 5 attached)'
              : 'Attach Banner Images (Up to 5 Auto-Sliding Images — ' + banner.imageSlides.length + ' / 5 attached)'
          }}
        </label>

        @if (banner.mediaType === 'VIDEO') {
          <div class="upload-grid">
            <div class="upload-box">
              <strong>Add Video Slide ({{ banner.videoSlides.length }}/5 · MP4 / WebM, max 50 MB)</strong>
              <input
                type="file"
                accept="video/mp4,video/webm"
                (change)="onVideoSelected($event)"
                [disabled]="uploadingMedia() || banner.videoSlides.length >= 5"
              />
              @if (uploadProgress() !== null) {
                <div class="prog-wrap">
                  <div class="prog-bar" [style.width.%]="uploadProgress()"></div>
                  <span>Uploading video... {{ uploadProgress() }}%</span>
                </div>
              }
              <div class="url-add-row">
                <input
                  type="text"
                  class="mini-inp"
                  [(ngModel)]="newVideoUrl"
                  placeholder="Or paste MP4/WebM URL..."
                  [disabled]="banner.videoSlides.length >= 5"
                />
                <button
                  type="button"
                  class="mini-btn"
                  [disabled]="!newVideoUrl.trim() || banner.videoSlides.length >= 5"
                  (click)="addVideoByUrl()"
                >
                  + Add URL
                </button>
              </div>
            </div>

            <div class="upload-box">
              <strong>Default Video Poster Image (Optional thumbnail while loading)</strong>
              <input type="file" accept="image/*" (change)="onImageSelected($event, 'poster')" [disabled]="uploadingMedia()" />
              <mat-form-field appearance="outline" class="url-field">
                <mat-label>Poster Image URL</mat-label>
                <input matInput [(ngModel)]="banner.videoPosterUrl" placeholder="Auto-filled on image upload" />
              </mat-form-field>
            </div>
          </div>

          @if (banner.videoSlides.length > 0) {
            <div class="slides-grid">
              @for (slide of banner.videoSlides; track slide.url + $index; let idx = $index) {
                <div class="slide-card" [class.selected]="previewIndex() === idx">
                  <div class="slide-media" (click)="previewIndex.set(idx)">
                    <video [src]="previewMediaUrl(slide.url)" muted playsinline></video>
                    <span class="slide-num">Video {{ idx + 1 }}</span>
                  </div>
                  <input
                    type="text"
                    class="slide-title-inp"
                    [(ngModel)]="slide.title"
                    placeholder="Slide caption (optional)"
                  />
                  <div class="slide-actions">
                    <button type="button" class="mini-btn" [disabled]="idx === 0" (click)="moveSlide('video', idx, -1)" title="Move Left">←</button>
                    <button type="button" class="mini-btn" [disabled]="idx === banner.videoSlides.length - 1" (click)="moveSlide('video', idx, 1)" title="Move Right">→</button>
                    <button type="button" class="mini-btn" (click)="previewIndex.set(idx)">Preview</button>
                    <button type="button" class="mini-btn danger" (click)="removeSlide('video', idx)">✕</button>
                  </div>
                </div>
              }
            </div>
          }

          <div class="toggle-row">
            <mat-checkbox [(ngModel)]="banner.videoAutoAdvance">Auto-Advance Playlist (Video 1 → 2 → 3 → 4 → 5)</mat-checkbox>
            <mat-checkbox [(ngModel)]="banner.autoplay">Autoplay on load</mat-checkbox>
            <mat-checkbox [(ngModel)]="banner.loop">Loop</mat-checkbox>
            <mat-checkbox [(ngModel)]="banner.muted">Start Muted (recommended)</mat-checkbox>
            <mat-checkbox [(ngModel)]="banner.showEditorPick">Show Editor's Pick Card</mat-checkbox>
          </div>
        } @else {
          <div class="upload-grid">
            <div class="upload-box">
              <strong>Add Banner Image Slide ({{ banner.imageSlides.length }}/5 · JPG / PNG / WEBP / AVIF)</strong>
              <input
                type="file"
                accept="image/*"
                (change)="onImageSelected($event, 'hero')"
                [disabled]="uploadingMedia() || banner.imageSlides.length >= 5"
              />
              <div class="url-add-row">
                <input
                  type="text"
                  class="mini-inp"
                  [(ngModel)]="newImageUrl"
                  placeholder="Or paste Image URL..."
                  [disabled]="banner.imageSlides.length >= 5"
                />
                <button
                  type="button"
                  class="mini-btn"
                  [disabled]="!newImageUrl.trim() || banner.imageSlides.length >= 5"
                  (click)="addImageByUrl()"
                >
                  + Add URL
                </button>
              </div>
            </div>
            <div class="upload-box">
              <strong>Automatic Sliding &amp; Display Options</strong>
              <div class="toggle-row vertical">
                <mat-checkbox [(ngModel)]="banner.imageAutoSlide">Enable Automatic Image Sliding</mat-checkbox>
                <mat-checkbox [(ngModel)]="banner.showEditorPick">Show Editor's Pick Product Card</mat-checkbox>
              </div>
              <mat-form-field appearance="outline" class="url-field">
                <mat-label>Auto-Slide Speed</mat-label>
                <mat-select [(ngModel)]="banner.imageSlideIntervalSec">
                  <mat-option [value]="3">Fast (Every 3 seconds)</mat-option>
                  <mat-option [value]="5">Standard (Every 5 seconds)</mat-option>
                  <mat-option [value]="7">Relaxed (Every 7 seconds)</mat-option>
                  <mat-option [value]="10">Editorial (Every 10 seconds)</mat-option>
                </mat-select>
              </mat-form-field>
            </div>
          </div>

          @if (banner.imageSlides.length > 0) {
            <div class="slides-grid">
              @for (slide of banner.imageSlides; track slide.url + $index; let idx = $index) {
                <div class="slide-card" [class.selected]="previewIndex() === idx">
                  <div class="slide-media" (click)="previewIndex.set(idx)">
                    <img [src]="previewMediaUrl(slide.url)" [alt]="slide.title || 'Banner Slide'" />
                    <span class="slide-num">Slide {{ idx + 1 }}</span>
                  </div>
                  <input
                    type="text"
                    class="slide-title-inp"
                    [(ngModel)]="slide.title"
                    placeholder="Slide caption (optional)"
                  />
                  <div class="slide-actions">
                    <button type="button" class="mini-btn" [disabled]="idx === 0" (click)="moveSlide('image', idx, -1)" title="Move Left">←</button>
                    <button type="button" class="mini-btn" [disabled]="idx === banner.imageSlides.length - 1" (click)="moveSlide('image', idx, 1)" title="Move Right">→</button>
                    <button type="button" class="mini-btn" (click)="previewIndex.set(idx)">Preview</button>
                    <button type="button" class="mini-btn danger" (click)="removeSlide('image', idx)">✕</button>
                  </div>
                </div>
              }
            </div>
          }
        }
      </div>

      <!-- 4. Custom Copy & Visual Tuning -->
      <div class="studio-section">
        <label class="sec-lbl">4. Customize Copy, Height &amp; Contrast</label>
        <div class="grid-form">
          <mat-form-field appearance="outline"><mat-label>Eyebrow Badge</mat-label><input matInput [(ngModel)]="banner.badge" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Hero Headline</mat-label><input matInput [(ngModel)]="banner.headline" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Primary CTA Label</mat-label><input matInput [(ngModel)]="banner.ctaText" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Secondary CTA Label</mat-label><input matInput [(ngModel)]="banner.secondaryCtaText" /></mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Banner Height</mat-label>
            <mat-select [(ngModel)]="banner.height">
              <mat-option value="COMPACT">Compact (420px)</mat-option>
              <mat-option value="STANDARD">Standard (540px)</mat-option>
              <mat-option value="TALL">Tall Cinema (660px)</mat-option>
            </mat-select>
          </mat-form-field>
          <div class="slider-box">
            <span>Overlay Darkness: <strong>{{ (banner.overlayOpacity * 100).toFixed(0) }}%</strong></span>
            <input type="range" min="0.15" max="0.80" step="0.05" [(ngModel)]="banner.overlayOpacity" />
          </div>
          <mat-form-field appearance="outline" class="full">
            <mat-label>Hero Subheadline (defaults to Store Tagline if empty)</mat-label>
            <input matInput [(ngModel)]="banner.subheadline" placeholder="Discover breathable handloom weaves, festive drops, and direct craft..." />
          </mat-form-field>
        </div>
      </div>

      <!-- 5. Live Storefront Hero Preview -->
      <div class="studio-section">
        <label class="sec-lbl">
          5. Live Storefront Preview ({{ banner.layout }} · {{ banner.mediaType }}
          @if (activeSlides().length > 1) { · Slide {{ safePreviewIdx() + 1 }} of {{ activeSlides().length }} })
        </label>
        <div class="live-preview" [class.prev-split]="banner.layout === 'SPLIT_EDITORIAL'" [class.prev-stage]="banner.layout === 'CARD_SHOWCASE'">
          @if (banner.layout === 'CINEMATIC_FULL') {
            <div class="prev-media-bg">
              @if (banner.mediaType === 'VIDEO' && activePreviewUrl()) {
                <video [src]="activePreviewUrl()" [poster]="previewMediaUrl(banner.videoPosterUrl) || ''" autoplay muted loop playsinline></video>
              } @else if (activePreviewUrl()) {
                <img [src]="activePreviewUrl()" alt="Banner Preview" />
              } @else {
                <div class="prev-default-grad"></div>
              }
              <div class="prev-tint" [style.opacity]="banner.overlayOpacity"></div>
            </div>
            <div class="prev-overlay-copy">
              <span class="prev-pill">{{ banner.badge || 'NEW SEASON' }}</span>
              <h3>{{ banner.headline || storeForm.controls.storeName.value || 'Your Store Headline' }}</h3>
              <p>{{ banner.subheadline || storeForm.controls.tagline.value || 'Your store tagline appears here.' }}</p>
              <div class="prev-ctas">
                <span class="prev-btn primary">{{ banner.ctaText || 'Shop Collection' }} &rarr;</span>
                <span class="prev-btn ghost">{{ banner.secondaryCtaText || 'Explore Catalog' }}</span>
              </div>
            </div>
          } @else if (banner.layout === 'SPLIT_EDITORIAL') {
            <div class="prev-split-copy">
              <span class="prev-pill dark">{{ banner.badge || 'NEW SEASON' }}</span>
              <h3>{{ banner.headline || storeForm.controls.storeName.value || 'Your Store Headline' }}</h3>
              <p>{{ banner.subheadline || storeForm.controls.tagline.value || 'Clean editorial brand story paired with dynamic showcase media.' }}</p>
              <div class="prev-ctas">
                <span class="prev-btn dark">{{ banner.ctaText || 'Shop Collection' }} &rarr;</span>
              </div>
            </div>
            <div class="prev-split-media">
              @if (banner.mediaType === 'VIDEO' && activePreviewUrl()) {
                <video [src]="activePreviewUrl()" [poster]="previewMediaUrl(banner.videoPosterUrl) || ''" autoplay muted loop playsinline></video>
              } @else if (activePreviewUrl()) {
                <img [src]="activePreviewUrl()" alt="Banner Preview" />
              } @else {
                <div class="prev-placeholder">{{ banner.mediaType === 'VIDEO' ? 'Upload up to 5 MP4/WebM Videos' : 'Upload up to 5 Banner Images' }}</div>
              }
            </div>
          } @else {
            <div class="prev-stage-copy">
              <span class="prev-pill dark">{{ banner.badge || 'NEW SEASON' }}</span>
              <h3>{{ banner.headline || storeForm.controls.storeName.value || 'Your Store Headline' }}</h3>
              <p>{{ banner.subheadline || storeForm.controls.tagline.value || 'Centered campaign statement above a cinema-framed showcase.' }}</p>
            </div>
            <div class="prev-stage-frame">
              @if (banner.mediaType === 'VIDEO' && activePreviewUrl()) {
                <video [src]="activePreviewUrl()" [poster]="previewMediaUrl(banner.videoPosterUrl) || ''" autoplay muted loop playsinline></video>
              } @else if (activePreviewUrl()) {
                <img [src]="activePreviewUrl()" alt="Banner Preview" />
              } @else {
                <div class="prev-placeholder">{{ banner.mediaType === 'VIDEO' ? 'Upload up to 5 MP4/WebM Videos' : 'Upload up to 5 Banner Images' }}</div>
              }
            </div>
          }
        </div>
      </div>
    </mat-card>

    <mat-card class="panel">
      <h2>Store Identity &amp; SEO</h2>
      <form [formGroup]="storeForm" (ngSubmit)="saveSettings()" class="grid-form">
        <mat-form-field appearance="outline"><mat-label>Store Name</mat-label><input matInput formControlName="storeName" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Tagline</mat-label><input matInput formControlName="tagline" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Currency</mat-label><input matInput formControlName="currency" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Default Tax Rate (%)</mat-label><input matInput type="number" formControlName="defaultTaxRate" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Primary Color</mat-label><input matInput formControlName="primaryColor" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>SEO Title</mat-label><input matInput formControlName="seoTitle" /></mat-form-field>
        <div class="full"><button mat-flat-button color="primary" type="submit">Save Store &amp; Banner Settings</button></div>
      </form>
    </mat-card>

    <mat-card class="panel">
      <h2>Tenant Customer Payment Gateway (Direct Merchant Account)</h2>
      <p class="hint">Customer payments go directly to your configured merchant account, strictly separated from PIVEXA SaaS billing. Secret keys are encrypted with AES-256-GCM and never displayed again.</p>
      <form [formGroup]="payForm" (ngSubmit)="saveGateway()" class="grid-form">
        <mat-form-field appearance="outline">
          <mat-label>Provider</mat-label>
          <mat-select formControlName="provider">
            <mat-option value="COD">Cash on Delivery (COD)</mat-option>
            <mat-option value="RAZORPAY">Razorpay (Tenant Account)</mat-option>
            <mat-option value="CASHFREE">Cashfree (Tenant Account)</mat-option>
            <mat-option value="PHONEPE">PhonePe (Tenant Account)</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Public Key / Merchant ID</mat-label><input matInput formControlName="publicKey" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Secret Key (encrypted at rest)</mat-label><input matInput type="password" formControlName="secretKey" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Webhook Secret (encrypted at rest)</mat-label><input matInput type="password" formControlName="webhookSecret" /></mat-form-field>
        <div class="full checks">
          <mat-checkbox formControlName="isEnabled">Enabled</mat-checkbox>
          <mat-checkbox formControlName="isTestMode">Test / Sandbox Mode</mat-checkbox>
        </div>
        <div class="full"><button mat-flat-button color="primary" type="submit">Save Payment Provider</button></div>
      </form>
    </mat-card>

    <!-- CUSTOM DOMAIN MANAGER -->
    <mat-card class="panel">
      <span class="eyebrow">WHITE-LABEL STOREFRONT ADDRESS</span>
      <h2>Custom Domain Manager</h2>
      <p class="hint">
        Connect your own domain (e.g. <code>www.yourbrand.in</code> or <code>yourshop.com</code>) so no PIVEXA branding appears in your store URL. Available on paid plans (Starter &amp; above).
      </p>
      <div class="dns-tip">
        <strong>DNS Setup:</strong> In your domain registrar (Cloudflare, GoDaddy, Namecheap, Porkbun), add a
        <code>CNAME</code> record pointing your domain to your PIVEXA storefront host, then click <strong>Verify DNS</strong> below.
      </div>
      <div class="domain-add-row">
        <mat-form-field appearance="outline" class="grow">
          <mat-label>Custom Domain (e.g. shop.yourbrand.in)</mat-label>
          <input matInput [(ngModel)]="newCustomDomain" placeholder="www.yourbrand.in" />
        </mat-form-field>
        <button mat-flat-button color="primary" type="button" [disabled]="!newCustomDomain.trim()" (click)="addCustomDomain()">
          Add Domain
        </button>
      </div>
      @if (domains().length > 0) {
        <table class="tbl">
          <thead><tr><th>Domain</th><th>Type</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            @for (d of domains(); track d.id) {
              <tr>
                <td>
                  <strong>{{ d.domain }}</strong>
                  @if (d.isPrimary) { <span class="badge-ok">PRIMARY</span> }
                </td>
                <td>{{ d.type }}</td>
                <td>
                  <span [class]="d.verifiedAt ? 'badge-ok' : 'badge-warn'">
                    {{ d.verifiedAt ? 'VERIFIED' : 'PENDING DNS' }}
                  </span>
                </td>
                <td class="dom-acts">
                  @if (!d.verifiedAt) {
                    <button type="button" class="mini-btn" (click)="verifyDomain(d)">Verify DNS</button>
                  }
                  @if (d.verifiedAt && !d.isPrimary) {
                    <button type="button" class="mini-btn" (click)="setPrimaryDomain(d)">Set Primary</button>
                  }
                  @if (!d.isPrimary && d.type === 'CUSTOM_DOMAIN') {
                    <button type="button" class="mini-btn danger" (click)="removeDomain(d)">Remove</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </mat-card>

    <!-- SELF-SERVICE SUBSCRIPTION, PLAN UPGRADE & SAAS INVOICES -->
    @if (subscription(); as sub) {
      <mat-card class="panel">
        <div class="sub-head">
          <div>
            <span class="eyebrow">PIVEXA SAAS SUBSCRIPTION</span>
            <h2>Plan, Usage, Upgrade &amp; Invoices</h2>
            <p class="hint">
              Active Plan: <strong>{{ sub.subscription?.plan?.name || 'None' }}</strong> ·
              Status: <strong>{{ sub.subscription?.status || 'NONE' }}</strong> ·
              Renews / Ends: <strong>{{ sub.subscription?.currentPeriodEnd | date: 'mediumDate' }}</strong>
            </p>
          </div>
          <div class="cycle-toggle">
            <button type="button" [class.active]="billingCycle() === 'MONTHLY'" (click)="billingCycle.set('MONTHLY')">Monthly</button>
            <button type="button" [class.active]="billingCycle() === 'ANNUAL'" (click)="billingCycle.set('ANNUAL')">Annual (Save ~17%)</button>
            @if (sub.subscription && sub.subscription.status !== 'CANCELLED') {
              <button type="button" class="mini-btn danger" (click)="cancelPlan()">Cancel Plan</button>
            }
          </div>
        </div>

        <div class="usage-strip">
          <div class="u-box">
            <span>Products</span>
            <strong>{{ sub.usage?.productsCount ?? 0 }} / {{ sub.subscription?.plan?.maxProducts ?? '—' }}</strong>
          </div>
          <div class="u-box">
            <span>Staff Seats</span>
            <strong>{{ sub.usage?.staffCount ?? 0 }} / {{ sub.subscription?.plan?.maxStaff ?? '—' }}</strong>
          </div>
          <div class="u-box">
            <span>Orders This Month</span>
            <strong>{{ sub.usage?.ordersThisMonth ?? 0 }} / {{ sub.subscription?.plan?.maxOrdersPerMonth ?? '—' }}</strong>
          </div>
        </div>

        @if (publicPlans().length > 0) {
          <div class="plans-grid">
            @for (pl of publicPlans(); track pl.id) {
              <div class="plan-card" [class.current]="sub.subscription?.plan?.id === pl.id">
                <div class="pl-top">
                  <strong>{{ pl.name }}</strong>
                  @if (sub.subscription?.plan?.id === pl.id) {
                    <span class="badge-ok">CURRENT</span>
                  }
                </div>
                <div class="pl-price">
                  {{ (billingCycle() === 'ANNUAL' ? pl.annualPrice : pl.monthlyPrice) | currency: pl.currency : 'symbol' : '1.0-0' }}
                  <span>/ {{ billingCycle() === 'ANNUAL' ? 'year' : 'month' }}</span>
                </div>
                <p class="pl-desc">{{ pl.description }}</p>
                <ul class="pl-limits">
                  <li>Up to {{ pl.maxProducts }} products</li>
                  <li>Up to {{ pl.maxStaff }} staff members</li>
                  <li>Up to {{ pl.maxOrdersPerMonth }} orders / month</li>
                  <li>{{ pl.maxStorageMb }} MB media storage</li>
                </ul>
                <button
                  mat-flat-button
                  color="primary"
                  type="button"
                  [disabled]="sub.subscription?.plan?.id === pl.id"
                  (click)="switchPlan(pl)"
                >
                  {{ sub.subscription?.plan?.id === pl.id ? 'Active Plan' : 'Select ' + pl.name }}
                </button>
              </div>
            }
          </div>
        }

        @if (subInvoices().length > 0) {
          <h3 style="margin: 22px 0 8px; font-size: 15px;">Your PIVEXA Subscription Invoices</h3>
          <table class="tbl">
            <thead><tr><th>Invoice #</th><th>Amount</th><th>Status</th><th>Due Date</th><th>Paid At</th></tr></thead>
            <tbody>
              @for (inv of subInvoices(); track inv.id) {
                <tr>
                  <td><code>{{ inv.invoiceNumber }}</code></td>
                  <td><strong>{{ inv.totalAmount | currency: inv.currency : 'symbol' : '1.0-2' }}</strong></td>
                  <td><span [class]="inv.status === 'PAID' ? 'badge-ok' : 'badge-warn'">{{ inv.status }}</span></td>
                  <td>{{ inv.dueDate | date: 'mediumDate' }}</td>
                  <td>{{ inv.paidAt ? (inv.paidAt | date: 'mediumDate') : '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </mat-card>
    }
  `,
  styles: [
    `
      .head { margin-bottom: 16px; }
      .eyebrow { font-size: 11px; font-weight: 800; letter-spacing: 0.14em; color: #059669; }
      .head h1 { margin: 4px 0; font-size: 25px; font-weight: 800; }
      .head p { margin: 0; color: #475569; font-size: 14px; }
      .banner { padding: 11px 14px; border-radius: 10px; margin-bottom: 12px; font-size: 13px; font-weight: 600; }
      .banner.ok { background: #dcfce7; color: #166534; }
      .banner.err { background: #fee2e2; color: #991b1b; }
      .panel { padding: 22px; margin-bottom: 18px; }
      .panel h2 { margin: 2px 0 8px; font-size: 17px; font-weight: 800; }
      .hint { font-size: 13px; color: #64748b; margin: 0 0 12px; }
      .studio-panel { border: 1.5px solid #cbd5e1 !important; }
      .studio-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; flex-wrap: wrap; margin-bottom: 14px; }
      .studio-section { margin-top: 16px; padding-top: 16px; border-top: 1px solid #e2e8f0; }
      .sec-lbl { display: block; font-size: 12.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #0f172a; margin-bottom: 10px; }
      .mode-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 12px; }
      .choice-card, .layout-card { text-align: left; border: 1.5px solid #cbd5e1; background: #fff; border-radius: 14px; padding: 14px 16px; cursor: pointer; display: flex; flex-direction: column; gap: 4px; font-family: inherit; transition: all 0.16s ease; }
      .choice-card strong, .layout-card strong { font-size: 14.5px; color: #0f172a; }
      .choice-card span, .layout-card span { font-size: 12px; color: #64748b; line-height: 1.45; }
      .choice-tag { font-size: 10px !important; font-weight: 800; letter-spacing: 0.1em; color: #059669 !important; }
      .choice-card.active, .layout-card.active { border-color: #0f172a; background: #f8fafc; box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.12); }
      .layout-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
      .wire { height: 64px; border-radius: 8px; background: #e2e8f0; margin-bottom: 8px; padding: 8px; display: flex; gap: 8px; align-items: center; }
      .wire-full { background: linear-gradient(110deg, #0f172a, #334155); justify-content: space-between; }
      .wire-full .w-text { display: flex; flex-direction: column; gap: 5px; width: 55%; }
      .wire-full .w-text span { height: 7px; border-radius: 4px; background: rgba(255,255,255,0.8); }
      .wire-full .w-text span:last-child { width: 65%; opacity: 0.5; }
      .wire-full .w-card { width: 30%; height: 100%; border-radius: 6px; background: rgba(255,255,255,0.22); border: 1px solid rgba(255,255,255,0.35); }
      .wire-split { background: #f8fafc; border: 1px solid #cbd5e1; }
      .wire-split .w-left { flex: 1; display: flex; flex-direction: column; gap: 5px; }
      .wire-split .w-left span { height: 7px; border-radius: 4px; background: #0f172a; width: 85%; }
      .wire-split .w-left span:last-child { width: 55%; background: #94a3b8; }
      .wire-split .w-media { flex: 1; height: 100%; border-radius: 6px; background: linear-gradient(135deg, #0f172a, #475569); }
      .wire-stage { flex-direction: column; background: #f8fafc; border: 1px solid #cbd5e1; gap: 5px; }
      .wire-stage .w-top { width: 100%; display: flex; justify-content: center; }
      .wire-stage .w-top span { width: 45%; height: 6px; border-radius: 4px; background: #0f172a; }
      .wire-stage .w-stage-media { width: 100%; flex: 1; border-radius: 6px; background: linear-gradient(135deg, #0f172a, #334155); }
      .upload-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
      .upload-box { border: 1px dashed #cbd5e1; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 10px; font-size: 13px; background: #fafafa; }
      .url-add-row { display: flex; gap: 6px; }
      .mini-inp { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 7px 10px; font-size: 12.5px; font-family: inherit; }
      .mini-btn { border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 8px; padding: 5px 9px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .mini-btn:disabled { opacity: 0.4; cursor: not-allowed; }
      .mini-btn.danger { color: #b91c1c; border-color: #fecaca; }
      .slides-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap: 10px; margin-top: 12px; }
      .slide-card { border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 8px; background: #fff; display: flex; flex-direction: column; gap: 6px; }
      .slide-card.selected { border-color: #0f172a; box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.12); }
      .slide-media { position: relative; height: 96px; border-radius: 8px; overflow: hidden; background: #0f172a; cursor: pointer; }
      .slide-media video, .slide-media img { width: 100%; height: 100%; object-fit: cover; }
      .slide-num { position: absolute; top: 5px; left: 5px; background: rgba(15, 23, 42, 0.85); color: #fff; font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 999px; }
      .slide-title-inp { width: 100%; box-sizing: border-box; border: 1px solid #e2e8f0; border-radius: 6px; padding: 5px 8px; font-size: 11.5px; font-family: inherit; }
      .slide-actions { display: flex; gap: 4px; justify-content: space-between; }
      .url-field { width: 100%; margin-bottom: -14px; }
      .prog-wrap { background: #e2e8f0; border-radius: 999px; height: 18px; position: relative; overflow: hidden; }
      .prog-bar { height: 100%; background: #059669; transition: width 0.2s ease; }
      .prog-wrap span { position: absolute; inset: 0; display: grid; place-items: center; font-size: 11px; font-weight: 700; color: #0f172a; }
      .toggle-row { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 10px; }
      .toggle-row.vertical { flex-direction: column; gap: 6px; margin-top: 0; }
      .slider-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; display: flex; flex-direction: column; justify-content: center; gap: 6px; font-size: 12.5px; }
      .live-preview { position: relative; border-radius: 16px; overflow: hidden; min-height: 240px; background: #0b1120; color: #fff; display: flex; align-items: center; }
      .prev-media-bg { position: absolute; inset: 0; }
      .prev-media-bg video, .prev-media-bg img { width: 100%; height: 100%; object-fit: cover; }
      .prev-default-grad { width: 100%; height: 100%; background: linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #334155 100%); }
      .prev-tint { position: absolute; inset: 0; background: #0b1120; }
      .prev-overlay-copy { position: relative; z-index: 2; padding: 28px; max-width: 560px; }
      .prev-pill { display: inline-block; font-size: 10px; font-weight: 800; letter-spacing: 0.12em; padding: 4px 10px; border-radius: 999px; background: rgba(251, 191, 36, 0.2); color: #fde68a; border: 1px solid rgba(251, 191, 36, 0.4); }
      .prev-pill.dark { background: #fef3c7; color: #92400e; border-color: #fde68a; }
      .prev-overlay-copy h3, .prev-split-copy h3, .prev-stage-copy h3 { margin: 10px 0 6px; font-size: 24px; line-height: 1.15; }
      .prev-overlay-copy p { margin: 0 0 14px; font-size: 13px; color: #cbd5e1; }
      .prev-ctas { display: flex; gap: 8px; flex-wrap: wrap; }
      .prev-btn { padding: 7px 14px; border-radius: 8px; font-size: 12px; font-weight: 700; }
      .prev-btn.primary { background: #fff; color: #0b1120; }
      .prev-btn.ghost { border: 1px solid rgba(255,255,255,0.4); color: #fff; }
      .prev-btn.dark { background: #0f172a; color: #fff; }
      .live-preview.prev-split { background: #f8fafc; color: #0f172a; border: 1px solid #e2e8f0; display: grid; grid-template-columns: 1fr 1fr; padding: 20px; gap: 20px; }
      .prev-split-copy p, .prev-stage-copy p { margin: 0 0 12px; font-size: 13px; color: #475569; }
      .prev-split-media { height: 200px; border-radius: 12px; overflow: hidden; background: #0f172a; }
      .prev-split-media video, .prev-split-media img, .prev-stage-frame video, .prev-stage-frame img { width: 100%; height: 100%; object-fit: cover; }
      .live-preview.prev-stage { background: #f8fafc; color: #0f172a; border: 1px solid #e2e8f0; flex-direction: column; padding: 20px; gap: 14px; text-align: center; }
      .prev-stage-frame { width: 100%; height: 190px; border-radius: 14px; overflow: hidden; background: #0f172a; }
      .prev-placeholder { width: 100%; height: 100%; display: grid; place-items: center; color: #94a3b8; font-size: 13px; font-weight: 700; }
      .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
      .full { grid-column: 1 / -1; }
      .checks { display: flex; gap: 16px; }
      .dns-tip { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; border-radius: 10px; padding: 10px 14px; font-size: 12.5px; margin-bottom: 12px; }
      .domain-add-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
      .grow { flex: 1; min-width: 240px; }
      .dom-acts { display: flex; gap: 6px; flex-wrap: wrap; }
      .badge-ok { background: #dcfce7; color: #166534; font-size: 10.5px; font-weight: 800; padding: 2px 8px; border-radius: 999px; margin-left: 6px; }
      .badge-warn { background: #fef3c7; color: #92400e; font-size: 10.5px; font-weight: 800; padding: 2px 8px; border-radius: 999px; }
      .sub-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; flex-wrap: wrap; margin-bottom: 14px; }
      .cycle-toggle { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
      .cycle-toggle button:not(.mini-btn) { border: 1px solid #cbd5e1; background: #fff; border-radius: 9px; padding: 7px 12px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .cycle-toggle button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
      .usage-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin-bottom: 18px; }
      .u-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 11px 14px; }
      .u-box span { display: block; font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; }
      .u-box strong { font-size: 17px; font-weight: 800; color: #0f172a; }
      .plans-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
      .plan-card { border: 1.5px solid #e2e8f0; border-radius: 14px; padding: 16px; display: flex; flex-direction: column; gap: 8px; background: #fff; }
      .plan-card.current { border-color: #059669; background: #f0fdf4; }
      .pl-top { display: flex; justify-content: space-between; align-items: center; }
      .pl-price { font-size: 22px; font-weight: 800; color: #0f172a; }
      .pl-price span { font-size: 12px; font-weight: 600; color: #64748b; }
      .pl-desc { margin: 0; font-size: 12px; color: #64748b; }
      .pl-limits { margin: 0 0 8px; padding-left: 18px; font-size: 12px; color: #334155; display: flex; flex-direction: column; gap: 4px; flex: 1; }
      @media (max-width: 760px) { .live-preview.prev-split { grid-template-columns: 1fr; } }
    `,
  ],
})
export class SettingsPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly fb = inject(FormBuilder);
  private readonly modal = inject(PivexaModalService);

  readonly subscription = signal<any>(null);
  readonly domains = signal<any[]>([]);
  readonly publicPlans = signal<any[]>([]);
  readonly subInvoices = signal<any[]>([]);
  readonly billingCycle = signal<'MONTHLY' | 'ANNUAL'>('MONTHLY');
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly uploadingMedia = signal(false);
  readonly uploadProgress = signal<number | null>(null);
  readonly savingBanner = signal(false);
  readonly previewIndex = signal(0);

  newCustomDomain = '';
  newVideoUrl = '';
  newImageUrl = '';
  banner: StoreBannerConfig = { ...DEFAULT_BANNER, videoSlides: [], imageSlides: [] };

  readonly storeForm = this.fb.nonNullable.group({
    storeName: ['', Validators.required],
    tagline: [''],
    currency: ['INR'],
    defaultTaxRate: [0],
    primaryColor: ['#0F172A'],
    seoTitle: [''],
  });

  readonly payForm = this.fb.nonNullable.group({
    provider: ['COD', Validators.required],
    publicKey: [''],
    secretKey: [''],
    webhookSecret: [''],
    isEnabled: [true],
    isTestMode: [true],
  });

  ngOnInit(): void {
    this.api.getStoreSettings().subscribe({
      next: (s) => {
        if (!s) return;
        this.storeForm.patchValue(s);
        if (s.bannerConfigJson && typeof s.bannerConfigJson === 'object') {
          const merged: StoreBannerConfig = {
            ...DEFAULT_BANNER,
            ...s.bannerConfigJson,
            videoSlides: Array.isArray(s.bannerConfigJson.videoSlides) ? [...s.bannerConfigJson.videoSlides] : [],
            imageSlides: Array.isArray(s.bannerConfigJson.imageSlides) ? [...s.bannerConfigJson.imageSlides] : [],
          };
          if (merged.videoSlides.length === 0 && merged.videoUrl) {
            merged.videoSlides = [{ url: merged.videoUrl, title: 'Video 1' }];
          }
          if (merged.imageSlides.length === 0 && merged.imageUrl) {
            merged.imageSlides = [{ url: merged.imageUrl, title: 'Slide 1' }];
          }
          this.banner = merged;
        }
      },
      error: () => {},
    });
    this.loadSubscriptionAndDomains();
  }

  private loadSubscriptionAndDomains(): void {
    this.api.getCurrentSubscription().subscribe({
      next: (s) => this.subscription.set(s),
      error: () => {},
    });
    this.api.listDomains().subscribe({
      next: (list) => this.domains.set(list || []),
      error: () => {},
    });
    this.api.listPublicPlans().subscribe({
      next: (plans) => this.publicPlans.set(plans || []),
      error: () => {},
    });
    this.api.listMySubscriptionInvoices().subscribe({
      next: (inv) => this.subInvoices.set(inv?.items || []),
      error: () => {},
    });
  }

  addCustomDomain(): void {
    const domain = this.newCustomDomain.trim().toLowerCase();
    if (!domain) return;
    this.error.set(null);
    this.api.addCustomDomain(domain).subscribe({
      next: () => {
        this.newCustomDomain = '';
        this.feedback.set(`Custom domain "${domain}" added! Point your CNAME DNS record and click Verify DNS.`);
        this.loadSubscriptionAndDomains();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Custom domains require an eligible paid plan.'),
    });
  }

  verifyDomain(d: any): void {
    this.error.set(null);
    this.api.verifyDomain(d.id).subscribe({
      next: () => {
        this.feedback.set(`Domain "${d.domain}" verified!`);
        this.loadSubscriptionAndDomains();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Domain verification failed.'),
    });
  }

  setPrimaryDomain(d: any): void {
    this.error.set(null);
    this.api.setPrimaryDomain(d.id).subscribe({
      next: () => {
        this.feedback.set(`"${d.domain}" is now your primary storefront domain.`);
        this.loadSubscriptionAndDomains();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to set primary domain.'),
    });
  }

  async removeDomain(d: any): Promise<void> {
    const ok = await this.modal.confirm({
      eyebrow: 'CUSTOM DOMAINS',
      title: `Remove ${d.domain}?`,
      subtitle: 'Storefront traffic to this custom domain will stop resolving to your store.',
      tone: 'danger',
      confirmText: 'Remove Domain',
    });
    if (!ok) return;
    this.api.removeDomain(d.id).subscribe({
      next: () => {
        this.feedback.set(`Domain "${d.domain}" removed.`);
        this.loadSubscriptionAndDomains();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to remove domain.'),
    });
  }

  async switchPlan(pl: any): Promise<void> {
    const price = this.billingCycle() === 'ANNUAL' ? pl.annualPrice : pl.monthlyPrice;
    const ok = await this.modal.confirm({
      eyebrow: 'SUBSCRIPTION CHANGE',
      title: `Switch to ${pl.name}?`,
      subtitle: `Billing cycle: ${this.billingCycle()} (${pl.currency} ${price}). A PIVEXA subscription invoice will be generated.`,
      tone: 'info',
      confirmText: `Confirm ${pl.name}`,
    });
    if (!ok) return;
    this.error.set(null);
    this.api.changeSubscriptionPlan(pl.id, this.billingCycle()).subscribe({
      next: () => {
        this.feedback.set(`Plan updated to "${pl.name}" (${this.billingCycle()}). Check your invoices below.`);
        this.loadSubscriptionAndDomains();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to change subscription plan.'),
    });
  }

  async cancelPlan(): Promise<void> {
    const ok = await this.modal.confirm({
      eyebrow: 'CANCEL SUBSCRIPTION',
      title: 'Cancel your PIVEXA subscription?',
      subtitle: 'Your store remains active until the end of your current billing period, followed by a 30-day data export window.',
      tone: 'danger',
      confirmText: 'Cancel at Period End',
    });
    if (!ok) return;
    this.api.cancelSubscription(true).subscribe({
      next: () => {
        this.feedback.set('Subscription scheduled for cancellation at period end.');
        this.loadSubscriptionAndDomains();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to cancel subscription.'),
    });
  }

  previewMediaUrl(url?: string): string | null {
    if (!url || !url.trim()) return null;
    return resolveAssetUrl(url.trim());
  }

  activeSlides(): BannerMediaSlide[] {
    return this.banner.mediaType === 'VIDEO' ? this.banner.videoSlides : this.banner.imageSlides;
  }

  safePreviewIdx(): number {
    const list = this.activeSlides();
    if (list.length === 0) return 0;
    return Math.min(this.previewIndex(), list.length - 1);
  }

  activePreviewUrl(): string | null {
    const list = this.activeSlides();
    if (list.length > 0) {
      return this.previewMediaUrl(list[this.safePreviewIdx()]?.url);
    }
    return this.banner.mediaType === 'VIDEO'
      ? this.previewMediaUrl(this.banner.videoUrl)
      : this.previewMediaUrl(this.banner.imageUrl);
  }

  addVideoByUrl(): void {
    const url = this.newVideoUrl.trim();
    if (!url || this.banner.videoSlides.length >= 5) return;
    this.banner.videoSlides = [...this.banner.videoSlides, { url, title: `Video ${this.banner.videoSlides.length + 1}` }];
    this.banner.videoUrl = this.banner.videoSlides[0].url;
    this.banner.mediaType = 'VIDEO';
    this.previewIndex.set(this.banner.videoSlides.length - 1);
    this.newVideoUrl = '';
  }

  addImageByUrl(): void {
    const url = this.newImageUrl.trim();
    if (!url || this.banner.imageSlides.length >= 5) return;
    this.banner.imageSlides = [...this.banner.imageSlides, { url, title: `Slide ${this.banner.imageSlides.length + 1}` }];
    this.banner.imageUrl = this.banner.imageSlides[0].url;
    this.banner.mediaType = 'IMAGE';
    this.previewIndex.set(this.banner.imageSlides.length - 1);
    this.newImageUrl = '';
  }

  moveSlide(kind: 'video' | 'image', idx: number, dir: -1 | 1): void {
    const list = kind === 'video' ? [...this.banner.videoSlides] : [...this.banner.imageSlides];
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    if (kind === 'video') {
      this.banner.videoSlides = list;
      this.banner.videoUrl = list[0]?.url || '';
    } else {
      this.banner.imageSlides = list;
      this.banner.imageUrl = list[0]?.url || '';
    }
    this.previewIndex.set(target);
  }

  removeSlide(kind: 'video' | 'image', idx: number): void {
    const list = kind === 'video' ? [...this.banner.videoSlides] : [...this.banner.imageSlides];
    list.splice(idx, 1);
    if (kind === 'video') {
      this.banner.videoSlides = list;
      this.banner.videoUrl = list[0]?.url || '';
    } else {
      this.banner.imageSlides = list;
      this.banner.imageUrl = list[0]?.url || '';
    }
    this.previewIndex.set(Math.max(0, Math.min(this.previewIndex(), list.length - 1)));
  }

  onVideoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (this.banner.videoSlides.length >= 5) {
      this.error.set('Maximum 5 banner videos allowed. Remove one to upload another.');
      return;
    }
    if (!['video/mp4', 'video/webm'].includes(file.type)) {
      this.error.set('Please select an MP4 or WebM video file (up to 50 MB).');
      return;
    }
    this.uploadingMedia.set(true);
    this.uploadProgress.set(5);
    this.error.set(null);
    this.feedback.set(null);

    this.api.uploadBannerMedia(file, 'store_banner').subscribe({
      next: (ev) => {
        if (ev.type === HttpEventType.UploadProgress && ev.total) {
          this.uploadProgress.set(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
        } else if (ev.type === HttpEventType.Response) {
          const asset = ev.body?.data;
          this.uploadingMedia.set(false);
          this.uploadProgress.set(null);
          if (asset?.publicUrl || asset?.storageKey) {
            const url = asset.publicUrl || `/uploads/${asset.storageKey}`;
            const nextNum = this.banner.videoSlides.length + 1;
            this.banner.videoSlides = [...this.banner.videoSlides, { url, title: `Video ${nextNum}` }];
            this.banner.videoUrl = this.banner.videoSlides[0].url;
            this.banner.mediaType = 'VIDEO';
            this.previewIndex.set(this.banner.videoSlides.length - 1);
            this.feedback.set(`Video ${nextNum}/5 uploaded! Click "Save & Publish to Storefront" when ready.`);
          }
        }
      },
      error: (err) => {
        this.uploadingMedia.set(false);
        this.uploadProgress.set(null);
        this.error.set(err?.error?.error?.message || 'Video upload failed (max 50 MB MP4/WebM).');
      },
    });
    input.value = '';
  }

  async onImageSelected(event: Event, target: 'hero' | 'poster'): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (target === 'hero' && this.banner.imageSlides.length >= 5) {
      this.error.set('Maximum 5 banner images allowed. Remove one to upload another.');
      return;
    }
    this.uploadingMedia.set(true);
    this.error.set(null);
    this.feedback.set(null);
    try {
      const prepared = await prepareImageForUpload(file);
      this.api
        .uploadFile({
          originalName: prepared.originalName,
          mimeType: prepared.mimeType,
          base64Content: prepared.base64Content,
          purpose: 'store_banner',
        })
        .subscribe({
          next: (asset) => {
            this.uploadingMedia.set(false);
            const url = asset?.publicUrl || `/uploads/${asset?.storageKey}`;
            if (target === 'hero') {
              const nextNum = this.banner.imageSlides.length + 1;
              this.banner.imageSlides = [...this.banner.imageSlides, { url, title: `Slide ${nextNum}` }];
              this.banner.imageUrl = this.banner.imageSlides[0].url;
              this.banner.mediaType = 'IMAGE';
              this.previewIndex.set(this.banner.imageSlides.length - 1);
              this.feedback.set(`Banner Image ${nextNum}/5 uploaded! Click "Save & Publish to Storefront" to go live.`);
            } else {
              this.banner.videoPosterUrl = url;
              this.feedback.set('Video poster thumbnail uploaded! Click "Save & Publish to Storefront" to apply.');
            }
          },
          error: (err) => {
            this.uploadingMedia.set(false);
            this.error.set(err?.error?.error?.message || 'Image upload failed (max 10 MB).');
          },
        });
    } catch {
      this.uploadingMedia.set(false);
      this.error.set('Could not decode image file. Try JPG, PNG, WEBP, or AVIF.');
    }
    input.value = '';
  }

  saveSettings(): void {
    this.savingBanner.set(true);
    this.error.set(null);
    const cleanVideos = this.banner.videoSlides.slice(0, 5);
    const cleanImages = this.banner.imageSlides.slice(0, 5);
    const payload = {
      ...this.storeForm.getRawValue(),
      bannerConfigJson: {
        ...this.banner,
        videoSlides: cleanVideos,
        videoUrl: cleanVideos[0]?.url || this.banner.videoUrl || '',
        imageSlides: cleanImages,
        imageUrl: cleanImages[0]?.url || this.banner.imageUrl || '',
        overlayOpacity: Number(this.banner.overlayOpacity),
        imageSlideIntervalSec: Number(this.banner.imageSlideIntervalSec) || 5,
      },
    };
    this.api.updateStoreSettings(payload).subscribe({
      next: () => {
        this.savingBanner.set(false);
        this.feedback.set('Store settings & dynamic hero banner published live to your storefront!');
      },
      error: (err) => {
        this.savingBanner.set(false);
        this.error.set(err?.error?.error?.message || 'Failed to save settings.');
      },
    });
  }

  saveGateway(): void {
    const v = this.payForm.getRawValue();
    this.api
      .upsertPaymentProvider(v.provider, {
        isEnabled: v.isEnabled,
        isTestMode: v.isTestMode,
        publicKey: v.publicKey || undefined,
        secretKey: v.secretKey || undefined,
        webhookSecret: v.webhookSecret || undefined,
      })
      .subscribe({
        next: () => {
          this.payForm.patchValue({ secretKey: '', webhookSecret: '' });
          this.feedback.set(`${v.provider} payment configuration saved securely.`);
        },
        error: (err) => this.error.set(err?.error?.error?.message || 'Failed to save payment gateway.'),
      });
  }
}
