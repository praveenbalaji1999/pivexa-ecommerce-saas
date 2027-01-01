import { CurrencyPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Subscription } from 'rxjs';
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
  uniqueProductColours,
} from '../../shared/utils/product-image.util';

@Component({
  selector: 'pvx-sf-catalog',
  standalone: true,
  imports: [
    CurrencyPipe,
    FormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    StorefrontPaginationComponent,
  ],
  template: `
    <div class="container">
      <div class="header">
        <span class="eyebrow">STORE CATALOG</span>
        <h1>Explore All Styles</h1>
      </div>

      <div class="filter-bar">
        <mat-form-field appearance="outline" class="grow">
          <mat-label>Search apparel, kurtas, bags...</mat-label>
          <input matInput [(ngModel)]="search" (keyup.enter)="applyFilters()" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Category</mat-label>
          <mat-select [(ngModel)]="categoryId" (selectionChange)="applyFilters()">
            <mat-option value="">All Categories</mat-option>
            @for (c of categories(); track c.id) { <mat-option [value]="c.id">{{ c.name }}</mat-option> }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Sort By</mat-label>
          <mat-select [(ngModel)]="sort" (selectionChange)="applyFilters()">
            <mat-option value="createdAt:desc">Newest Arrivals</mat-option>
            <mat-option value="price:asc">Price: Low to High</mat-option>
            <mat-option value="price:desc">Price: High to Low</mat-option>
            <mat-option value="name:asc">Alphabetical A–Z</mat-option>
          </mat-select>
        </mat-form-field>
        <button class="btn-search" (click)="applyFilters()">Apply</button>
      </div>

      @if (products().length === 0) {
        <div class="empty">No matching products found. Try clearing your filters.</div>
      } @else {
        <div class="grid">
          @for (p of products(); track p.id) {
            <article class="card" [class.oos]="outOfStock(p)">
              <a [routerLink]="['/product', p.slug]" class="img-wrap">
                <img [src]="img(p)" [alt]="p.name" loading="lazy" />
                @if (outOfStock(p)) {
                  <span class="oos-badge">OUT OF STOCK</span>
                } @else if (savings(p) > 0) {
                  <span class="badge">-{{ savings(p) }}%</span>
                }
              </a>
              <div class="body">
                <div class="meta-row">
                  <span class="cat">{{ p.category?.name || 'Collection' }}</span>
                  @if (outOfStock(p)) {
                    <span class="stock-pill oos">Out of Stock</span>
                  } @else if (remaining(p) <= 0) {
                    <span class="stock-pill low">{{ inBag(p) }} in Bag · 0 left</span>
                  } @else if (remaining(p) <= 5) {
                    <span class="stock-pill low">Only {{ remaining(p) }} left</span>
                  } @else {
                    <span class="stock-pill in">{{ remaining(p) }} in Stock</span>
                  }
                </div>
                <a [routerLink]="['/product', p.slug]" class="title">{{ p.name }}</a>
                @if (colours(p).length > 0) {
                  <div class="swatch-strip">
                    @for (col of colours(p); track col) {
                      <span class="swatch-mini" [style.background]="swatch(col)" [title]="col"></span>
                    }
                  </div>
                }
                <div class="price-row">
                  <span class="now">{{ (p.discountPrice ?? p.sellingPrice) | currency: currency() : 'symbol' : '1.0-0' }}</span>
                  @if (p.discountPrice && p.discountPrice < p.sellingPrice) {
                    <span class="mrp">{{ p.sellingPrice | currency: currency() : 'symbol' : '1.0-0' }}</span>
                  }
                </div>
                <a [routerLink]="['/product', p.slug]" class="view-btn" [class.oos-btn]="outOfStock(p)">
                  {{ outOfStock(p) ? 'Out of Stock — View Details' : 'View Product' }}
                </a>
              </div>
            </article>
          }
        </div>

        <pvx-sf-pagination
          label="products"
          [page]="page()"
          [limit]="limit()"
          [total]="total()"
          [totalPages]="totalPages()"
          (pageChange)="onPageChange($event)"
          (limitChange)="onLimitChange($event)"
        />
      }
    </div>
  `,
  styles: [
    `
      .container { max-width: 1280px; margin: 0 auto; padding: 32px 24px; }
      .header { margin-bottom: 20px; }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pvx-accent); }
      .header h1 { font-family: var(--pvx-font-serif); font-size: 32px; margin: 4px 0 0; }
      .filter-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: center;
        background: #ffffff;
        padding: 16px 18px 0;
        border-radius: 14px;
        border: 1px solid var(--pvx-border);
        margin-bottom: 24px;
      }
      .grow { flex: 1; min-width: 240px; }
      .btn-search {
        background: var(--pvx-primary);
        color: #ffffff;
        border: none;
        border-radius: 10px;
        padding: 14px 24px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        margin-bottom: 20px;
      }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(265px, 1fr)); gap: 22px; }
      .card {
        background: #ffffff;
        border: 1px solid var(--pvx-border);
        border-radius: 16px;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        transition: transform 0.2s ease, box-shadow 0.2s ease;
      }
      .card:hover { transform: translateY(-4px); box-shadow: 0 16px 32px rgba(15, 23, 42, 0.09); }
      .img-wrap { position: relative; aspect-ratio: 4 / 5; background: #f5f3ef; overflow: hidden; }
      .img-wrap img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.3s ease; }
      .card:hover .img-wrap img { transform: scale(1.04); }
      .badge { position: absolute; top: 12px; left: 12px; background: #dc2626; color: #fff; font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: 999px; }
      .oos-badge { position: absolute; top: 12px; left: 12px; background: rgba(15, 23, 42, 0.92); color: #fff; font-size: 10.5px; font-weight: 800; letter-spacing: 0.08em; padding: 5px 10px; border-radius: 999px; }
      .card.oos .img-wrap img { filter: grayscale(0.55); opacity: 0.72; }
      .meta-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
      .stock-pill { font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; }
      .stock-pill.in { background: #ecfdf5; color: #047857; }
      .stock-pill.low { background: #fef3c7; color: #b45309; }
      .stock-pill.oos { background: #fee2e2; color: #b91c1c; }
      .view-btn.oos-btn { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
      .body { padding: 16px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
      .cat { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--pvx-muted); }
      .title { font-weight: 600; font-size: 15px; color: var(--pvx-ink); text-decoration: none; }
      .swatch-strip { display: flex; align-items: center; gap: 5px; margin-top: 2px; }
      .swatch-mini { width: 12px; height: 12px; border-radius: 50%; border: 1px solid rgba(15, 23, 42, 0.25); display: inline-block; }
      .price-row { display: flex; gap: 8px; align-items: baseline; margin: 4px 0 8px; }
      .now { font-size: 18px; font-weight: 700; }
      .mrp { font-size: 13px; color: #94a3b8; text-decoration: line-through; }
      .view-btn {
        margin-top: auto;
        text-align: center;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 9px;
        font-size: 13px;
        font-weight: 600;
        text-decoration: none;
        color: var(--pvx-ink);
      }
      .view-btn:hover { background: var(--pvx-primary); color: #ffffff; border-color: var(--pvx-primary); }
      .empty { padding: 40px; text-align: center; background: #ffffff; border-radius: 14px; border: 1px solid var(--pvx-border); color: var(--pvx-muted); }
    `,
  ],
})
export class CatalogPageComponent implements OnInit, OnDestroy {
  readonly store = inject(StoreContextService);
  private readonly api = inject(StorefrontApiService);
  private readonly realtime = inject(StorefrontRealtimeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private stockSub?: Subscription;

  search = '';
  categoryId = '';
  sort = 'createdAt:desc';
  readonly page = signal(1);
  readonly limit = signal(12);
  readonly total = signal(0);
  readonly totalPages = signal(1);
  readonly categories = signal<any[]>([]);
  readonly products = signal<any[]>([]);

  currency(): string {
    return this.store.branding()?.currency || 'INR';
  }
  img(p: any): string {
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
  remaining(p: any): number {
    return Math.max(0, getAvailableStock(p) - this.api.qtyInCart(p.id));
  }
  outOfStock(p: any): boolean {
    return isProductOutOfStock(p);
  }

  ngOnInit(): void {
    this.api.listCategories().subscribe({ next: (c) => this.categories.set(c), error: () => {} });
    this.route.queryParamMap.subscribe((params) => {
      this.categoryId = params.get('categoryId') || '';
      this.search = params.get('search') || '';
      const qPage = Number(params.get('page') || 1);
      const qLimit = Number(params.get('limit') || this.limit());
      this.page.set(qPage >= 1 ? qPage : 1);
      if ([12, 24, 48].includes(qLimit)) this.limit.set(qLimit);
      this.load();
    });
    this.stockSub = this.realtime.stockUpdated$.subscribe(() => this.load());
  }

  ngOnDestroy(): void {
    this.stockSub?.unsubscribe();
  }

  applyFilters(): void {
    this.page.set(1);
    this.syncQueryParams();
  }

  onPageChange(nextPage: number): void {
    this.page.set(nextPage);
    this.syncQueryParams();
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onLimitChange(nextLimit: number): void {
    this.limit.set(nextLimit);
    this.page.set(1);
    this.syncQueryParams();
  }

  private syncQueryParams(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        categoryId: this.categoryId || null,
        search: this.search.trim() || null,
        page: this.page() > 1 ? this.page() : null,
        limit: this.limit() !== 12 ? this.limit() : null,
      },
      queryParamsHandling: 'merge',
    });
    this.load();
  }

  load(): void {
    const [sortBy, sortOrder] = this.sort.split(':') as [string, 'asc' | 'desc'];
    this.api
      .listProducts({
        search: this.search || undefined,
        categoryId: this.categoryId || undefined,
        sortBy,
        sortOrder,
        page: this.page(),
        limit: this.limit(),
      })
      .subscribe({
        next: (r) => {
          this.products.set(r.items);
          this.total.set(r.total);
          this.totalPages.set(r.totalPages);
        },
        error: () => {},
      });
  }
}
