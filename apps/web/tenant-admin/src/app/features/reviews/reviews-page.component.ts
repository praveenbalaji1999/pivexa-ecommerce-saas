import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { PaginationBarComponent } from '../../shared/components/pagination-bar.component';
import { StatusPillComponent } from '../../shared/components/status-pill.component';

@Component({
  selector: 'pvx-ta-reviews',
  standalone: true,
  imports: [DatePipe, MatCardModule, MatButtonModule, StatusPillComponent, PaginationBarComponent],
  template: `
    <div class="head">
      <div>
        <span class="eyebrow">CUSTOMER TRUST &amp; MODERATION</span>
        <h1>Product Reviews Moderation</h1>
        <p>Approve genuine customer reviews to publish them on your storefront or reject spam.</p>
      </div>
      <div class="tabs">
        <button type="button" [class.active]="statusFilter() === 'ALL'" (click)="setFilter('ALL')">All ({{ reviews().length }})</button>
        <button type="button" [class.active]="statusFilter() === 'PENDING'" (click)="setFilter('PENDING')">Pending ({{ countBy('PENDING') }})</button>
        <button type="button" [class.active]="statusFilter() === 'APPROVED'" (click)="setFilter('APPROVED')">Approved ({{ countBy('APPROVED') }})</button>
        <button type="button" [class.active]="statusFilter() === 'REJECTED'" (click)="setFilter('REJECTED')">Rejected ({{ countBy('REJECTED') }})</button>
      </div>
    </div>

    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }

    <mat-card class="panel">
      @if (filtered().length === 0) {
        <p class="empty">No customer reviews in this filter yet.</p>
      } @else {
        <table class="tbl">
          <thead>
            <tr>
              <th>Product</th>
              <th>Customer</th>
              <th>Rating &amp; Review</th>
              <th>Status</th>
              <th>Date</th>
              <th>Moderation</th>
            </tr>
          </thead>
          <tbody>
            @for (r of paged(); track r.id) {
              <tr>
                <td>
                  <strong>{{ r.product?.name || 'Product' }}</strong>
                  <div class="sub"><code>{{ r.product?.sku }}</code></div>
                </td>
                <td>
                  <strong>{{ r.customer?.fullName || 'Shopper' }}</strong>
                  <div class="sub">{{ r.customer?.email }}</div>
                </td>
                <td>
                  <div class="stars">{{ stars(r.rating) }} ({{ r.rating }}/5)</div>
                  @if (r.title) { <strong>{{ r.title }}</strong> }
                  @if (r.comment) { <div class="comment">{{ r.comment }}</div> }
                </td>
                <td>
                  <pvx-ta-status-pill
                    [label]="r.status"
                    [variant]="r.status === 'APPROVED' ? 'ok' : (r.status === 'REJECTED' ? 'error' : 'warn')"
                  />
                </td>
                <td class="sub">{{ r.createdAt | date: 'mediumDate' }}</td>
                <td class="actions">
                  @if (r.status !== 'APPROVED') {
                    <button mat-stroked-button color="primary" (click)="moderate(r.id, 'APPROVED')">Approve</button>
                  }
                  @if (r.status !== 'REJECTED') {
                    <button mat-stroked-button color="warn" (click)="moderate(r.id, 'REJECTED')">Reject</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
        <pvx-ta-pagination
          label="reviews"
          [pageSizes]="[10, 20, 50]"
          [page]="page()"
          [limit]="limit()"
          [total]="filtered().length"
          [totalPages]="totalPages()"
          (pageChange)="page.set($event)"
          (limitChange)="limit.set($event); page.set(1)"
        />
      }
    </mat-card>
  `,
  styles: [
    `
      .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 14px; flex-wrap: wrap; margin-bottom: 16px; }
      .eyebrow { font-size: 11px; font-weight: 800; letter-spacing: 0.14em; color: #059669; }
      .head h1 { margin: 4px 0; font-size: 24px; font-weight: 800; }
      .head p { margin: 0; color: #475569; font-size: 14px; }
      .tabs { display: flex; gap: 6px; flex-wrap: wrap; }
      .tabs button { border: 1px solid #cbd5e1; background: #fff; border-radius: 9px; padding: 7px 12px; font-size: 12.5px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .tabs button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
      .banner { padding: 10px 14px; border-radius: 8px; margin-bottom: 12px; font-size: 13px; font-weight: 600; }
      .banner.ok { background: #dcfce7; color: #166534; }
      .banner.err { background: #fee2e2; color: #991b1b; }
      .panel { padding: 20px; }
      .stars { color: #d97706; font-weight: 800; font-size: 13px; margin-bottom: 2px; }
      .comment { font-size: 12.5px; color: #475569; max-width: 340px; }
      .sub { font-size: 11.5px; color: #64748b; }
      .actions { display: flex; gap: 6px; flex-wrap: wrap; }
      .empty { color: #64748b; font-size: 13.5px; }
    `,
  ],
})
export class ReviewsPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);

  readonly reviews = signal<any[]>([]);
  readonly statusFilter = signal<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  readonly page = signal(1);
  readonly limit = signal(10);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly filtered = computed(() => {
    const f = this.statusFilter();
    return f === 'ALL' ? this.reviews() : this.reviews().filter((r) => r.status === f);
  });
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.limit())));
  readonly paged = computed(() => {
    const start = (this.page() - 1) * this.limit();
    return this.filtered().slice(start, start + this.limit());
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.listReviews().subscribe({
      next: (list) => this.reviews.set(list || []),
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to load product reviews.'),
    });
  }

  countBy(status: string): number {
    return this.reviews().filter((r) => r.status === status).length;
  }

  setFilter(f: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'): void {
    this.statusFilter.set(f);
    this.page.set(1);
  }

  stars(n: number): string {
    const clamped = Math.max(1, Math.min(5, Math.round(Number(n) || 5)));
    return '★'.repeat(clamped) + '☆'.repeat(5 - clamped);
  }

  moderate(id: string, status: 'APPROVED' | 'REJECTED'): void {
    this.error.set(null);
    this.api.moderateReview(id, status).subscribe({
      next: () => {
        this.feedback.set(`Review ${status.toLowerCase()}!`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Moderation failed.'),
    });
  }
}
