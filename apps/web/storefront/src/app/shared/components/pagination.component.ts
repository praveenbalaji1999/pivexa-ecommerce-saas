import { Component, EventEmitter, Input, Output, computed, signal } from '@angular/core';

@Component({
  selector: 'pvx-sf-pagination',
  standalone: true,
  template: `
    @if (total > 0) {
      <nav class="sf-pg" aria-label="Pagination">
        <div class="sf-pg-meta">
          Showing <strong>{{ startItem() }}–{{ endItem() }}</strong> of <strong>{{ total }}</strong> {{ label }}
        </div>

        <div class="sf-pg-right">
          @if (showPageSize) {
            <label class="sf-pg-size">
              <span>Show:</span>
              <select [value]="limit" (change)="onLimit($event)">
                @for (sz of pageSizes; track sz) {
                  <option [value]="sz" [selected]="sz === limit">{{ sz }}</option>
                }
              </select>
            </label>
          }

          @if (totalPages > 1) {
            <div class="sf-pg-btns">
              <button type="button" class="pg-nav" [disabled]="page <= 1" (click)="go(page - 1)">&larr; Prev</button>
              @for (p of visiblePages(); track $index) {
                @if (p === '...') {
                  <span class="pg-dots">…</span>
                } @else {
                  <button type="button" class="pg-pill" [class.active]="p === page" (click)="go(+p)">{{ p }}</button>
                }
              }
              <button type="button" class="pg-nav" [disabled]="page >= totalPages" (click)="go(page + 1)">Next &rarr;</button>
            </div>
          }
        </div>
      </nav>
    }
  `,
  styles: [
    `
      .sf-pg {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
        margin-top: 28px;
        padding: 16px 20px;
        background: #ffffff;
        border: 1px solid var(--pvx-border, #e2e8f0);
        border-radius: 16px;
        font-size: 13.5px;
        color: var(--pvx-muted, #64748b);
      }
      .sf-pg-meta strong { color: var(--pvx-ink, #0f172a); }
      .sf-pg-right { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
      .sf-pg-size { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; }
      .sf-pg-size select {
        border: 1px solid var(--pvx-border, #cbd5e1);
        border-radius: 10px;
        padding: 6px 10px;
        background: #fff;
        font-weight: 700;
        color: var(--pvx-ink, #0f172a);
        cursor: pointer;
      }
      .sf-pg-btns { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .pg-nav, .pg-pill {
        border: 1px solid var(--pvx-border, #cbd5e1);
        background: #ffffff;
        color: var(--pvx-ink, #0f172a);
        border-radius: 10px;
        padding: 8px 14px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
        transition: all 0.16s ease;
      }
      .pg-pill { min-width: 38px; padding: 8px 10px; text-align: center; }
      .pg-nav:hover:not(:disabled), .pg-pill:hover:not(.active) {
        background: #f8fafc;
        border-color: var(--pvx-primary, #0f172a);
      }
      .pg-pill.active {
        background: var(--pvx-primary, #0f172a);
        color: #ffffff;
        border-color: var(--pvx-primary, #0f172a);
      }
      .pg-nav:disabled { opacity: 0.4; cursor: not-allowed; }
      .pg-dots { padding: 0 5px; color: #94a3b8; font-weight: 700; }
    `,
  ],
})
export class StorefrontPaginationComponent {
  private readonly _page = signal(1);
  private readonly _limit = signal(12);
  private readonly _total = signal(0);
  private readonly _totalPages = signal(1);

  @Input() label = 'styles';
  @Input() showPageSize = true;
  @Input() pageSizes = [12, 24, 48];

  @Input() set page(v: number) {
    this._page.set(Math.max(1, Number(v) || 1));
  }
  get page(): number {
    return this._page();
  }

  @Input() set limit(v: number) {
    this._limit.set(Math.max(1, Number(v) || 12));
  }
  get limit(): number {
    return this._limit();
  }

  @Input() set total(v: number) {
    this._total.set(Math.max(0, Number(v) || 0));
  }
  get total(): number {
    return this._total();
  }

  @Input() set totalPages(v: number) {
    this._totalPages.set(Math.max(1, Number(v) || 1));
  }
  get totalPages(): number {
    return Math.max(1, this._totalPages() || Math.ceil(this._total() / this._limit()));
  }

  @Output() pageChange = new EventEmitter<number>();
  @Output() limitChange = new EventEmitter<number>();

  readonly startItem = computed(() =>
    this._total() === 0 ? 0 : (this._page() - 1) * this._limit() + 1,
  );
  readonly endItem = computed(() =>
    Math.min(this._total(), this._page() * this._limit()),
  );

  readonly visiblePages = computed<Array<number | '...'>>(() => {
    const total = this.totalPages;
    const current = this._page();
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages: Array<number | '...'> = [1];
    if (current > 3) pages.push('...');
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (current < total - 2) pages.push('...');
    pages.push(total);
    return pages;
  });

  go(target: number): void {
    const clamped = Math.min(this.totalPages, Math.max(1, target));
    if (clamped !== this._page()) {
      this.pageChange.emit(clamped);
    }
  }

  onLimit(event: Event): void {
    const next = Number((event.target as HTMLSelectElement).value);
    if (next > 0 && next !== this._limit()) {
      this.limitChange.emit(next);
    }
  }
}
