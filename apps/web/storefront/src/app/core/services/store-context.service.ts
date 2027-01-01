import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Meta, Title } from '@angular/platform-browser';
import { map, tap } from 'rxjs';
import { ApiSuccessResponse } from '@pivexa/api-contracts';
import { environment } from '../../../environments/environment';

export interface StoreBannerMediaSlide {
  url: string;
  title?: string;
  posterUrl?: string;
}

export interface PublicStoreBannerConfig {
  mediaType?: 'IMAGE' | 'VIDEO';
  layout?: 'CINEMATIC_FULL' | 'SPLIT_EDITORIAL' | 'CARD_SHOWCASE';
  height?: 'COMPACT' | 'STANDARD' | 'TALL';
  videoUrl?: string;
  videoPosterUrl?: string;
  videoSlides?: StoreBannerMediaSlide[];
  videoAutoAdvance?: boolean;
  imageUrl?: string;
  imageSlides?: StoreBannerMediaSlide[];
  imageAutoSlide?: boolean;
  imageSlideIntervalSec?: number;
  badge?: string;
  headline?: string;
  subheadline?: string;
  ctaText?: string;
  secondaryCtaText?: string;
  overlayOpacity?: number;
  autoplay?: boolean;
  loop?: boolean;
  muted?: boolean;
  showEditorPick?: boolean;
}

export interface PublicStoreBranding {
  storeName: string;
  tagline?: string | null;
  primaryColor: string;
  secondaryColor: string;
  currency: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  supportEmail?: string | null;
  supportPhone?: string | null;
  bannerConfigJson?: PublicStoreBannerConfig | null;
}

@Injectable({ providedIn: 'root' })
export class StoreContextService {
  private readonly http = inject(HttpClient);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  readonly branding = signal<PublicStoreBranding | null>(null);
  readonly error = signal<string | null>(null);

  /**
   * Resolves storefront domain from window hostname in production, or
   * `?store=<slug-or-domain>` / localStorage override when running on localhost.
   */
  getStoreDomain(): string {
    const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    const isSharedDemoHost =
      !host ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.vercel.app') ||
      host.endsWith('.netlify.app') ||
      host.endsWith('.onrender.com');
    if (isSharedDemoHost) {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const storeParam = params.get('store')?.trim().toLowerCase();
        if (storeParam) {
          const normalized = storeParam.includes('.') ? storeParam : `${storeParam}.pivexa.local`;
          const prev = typeof localStorage !== 'undefined' ? localStorage.getItem('pvx_sf_domain') : null;
          if (typeof localStorage !== 'undefined') {
            if (prev && prev !== normalized) {
              localStorage.removeItem('pvx_sf_access_token');
              localStorage.removeItem('pvx_sf_customer');
            }
            localStorage.setItem('pvx_sf_domain', normalized);
          }
          return normalized;
        }
      }
      const override = typeof localStorage !== 'undefined' ? localStorage.getItem('pvx_sf_domain') : null;
      return override || environment.defaultStoreDomain;
    }
    return host;
  }

  loadBranding(): void {
    this.http
      .get<ApiSuccessResponse<PublicStoreBranding | null>>(`${environment.apiBaseUrl}/store-settings/public`)
      .pipe(
        map((r) => r.data),
        tap((data) => {
          if (!data) return;
          this.branding.set(data);
          this.title.setTitle(data.seoTitle || data.storeName || 'PIVEXA Store');
          if (data.seoDescription) {
            this.meta.updateTag({ name: 'description', content: data.seoDescription });
          }
          if (typeof document !== 'undefined') {
            document.documentElement.style.setProperty('--pvx-primary', data.primaryColor || '#0F172A');
            document.documentElement.style.setProperty('--pvx-secondary', data.secondaryColor || '#2563EB');
          }
        }),
      )
      .subscribe({
        next: () => this.error.set(null),
        error: () => this.error.set('Store domain is not yet configured or backend is offline.'),
      });
  }
}
