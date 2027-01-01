import { Component, EventEmitter, Input, Output, computed, signal } from '@angular/core';

@Component({
  selector: 'pvx-ta-pagination',
  standalone: true,
  template: `
    @if (total > 0) {
      <div class="pg-bar">
        <div class="pg-info">
          Showing <strong>{{ startItem() }}–{{ endItem() }}</strong> of <strong>{{ total }}</strong> {{ label }}
        </div>

        <div class="pg-controls">
          <label class="pg-size">
            <span>Rows:</span>
            <select [value]="limit" (change)="onLimit($event)">
              @for (sz of pageSizes; track sz) {
                <option [value]="sz" [selected]="sz === limit">{{ sz }}</option>
              }
            </select>
          </label>

          <div class="pg-btns">
            <button type="button" class="pg-btn" [disabled]="page <= 1" (click)="go(1)" title="First Page">«</button>
            <button type="button" class="pg-btn" [disabled]="page <= 1" (click)="go(page - 1)">‹ Prev</button>

            @for (p of visiblePages(); track $index) {
              @if (p === '...') {
                <span class="pg-dots">…</span>
              } @else {
                <button
                  type="button"
                  class="pg-num"
                  [class.active]="p === page"
                  (click)="go(+p)"
                >
                  {{ p }}
                </button>
              }
            }

            <button type="button" class="pg-btn" [disabled]="page >= totalPages" (click)="go(page + 1)">Next ›</button>
            <button type="button" class="pg-btn" [disabled]="page >= totalPages" (click)="go(totalPages)" title="Last Page">»</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .pg-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
        margin-top: 16px;
        padding-top: 14px;
        border-top: 1px solid #e2e8f0;
        font-size: 13px;
        color: #475569;
      }
      .pg-info strong { color: #0f172a; }
      .pg-controls { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
      .pg-size { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 600; }
      .pg-size select {
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        padding: 5px 8px;
        background: #fff;
        font-size: 12.5px;
        font-weight: 700;
        color: #0f172a;
        cursor: pointer;
      }
      .pg-btns { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
      .pg-btn, .pg-num {
        border: 1px solid #cbd5e1;
        background: #fff;
        color: #0f172a;
        border-radius: 8px;
        padding: 6px 11px;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
        transition: all 0.15s ease;
      }
      .pg-num { min-width: 34px; text-align: center; padding: 6px 8px; }
      .pg-btn:hover:not(:disabled), .pg-num:hover:not(.active) { background: #f1f5f9; border-color: #94a3b8; }
      .pg-num.active { background: #0f172a; color: #fff; border-color: #0f172a; }
      .pg-btn:disabled { opacity: 0.42; cursor: not-allowed; }
      .pg-dots { padding: 0 4px; color: #94a3b8; font-weight: 700; }
    `,
  ],
})
export class PaginationBarComponent {
  private readonly _page = signal(1);
  private readonly _limit = signal(12);
  private readonly _total = signal(0);
  private readonly _totalPages = signal(1);

  @Input() label = 'items';
  @Input() pageSizes = [12, 24, 50, 100];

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
