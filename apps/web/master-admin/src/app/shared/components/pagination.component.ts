import { Component, EventEmitter, Input, Output, computed, signal } from '@angular/core';

@Component({
  selector: 'pvx-ma-pagination',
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
            <button type="button" class="pg-btn" [disabled]="page <= 1" (click)="go(page - 1)">‹ Prev</button>
            <span class="pg-current">Page {{ page }} / {{ totalPages }}</span>
            <button type="button" class="pg-btn" [disabled]="page >= totalPages" (click)="go(page + 1)">Next ›</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .pg-bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 14px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 13px; color: #475569; }
      .pg-info strong { color: #0f172a; }
      .pg-controls { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
      .pg-size { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; font-size: 12.5px; }
      .pg-size select { border: 1px solid #cbd5e1; border-radius: 8px; padding: 4px 8px; background: #fff; font-weight: 700; }
      .pg-btns { display: flex; align-items: center; gap: 8px; }
      .pg-btn { border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; padding: 5px 11px; font-size: 12.5px; font-weight: 700; cursor: pointer; }
      .pg-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .pg-current { font-weight: 700; color: #0f172a; font-size: 12.5px; }
    `,
  ],
})
export class MasterAdminPaginationComponent {
  private readonly _page = signal(1);
  private readonly _limit = signal(20);
  private readonly _total = signal(0);
  private readonly _totalPages = signal(1);

  @Input() label = 'records';
  @Input() pageSizes = [10, 20, 50, 100];

  @Input() set page(v: number) { this._page.set(Math.max(1, Number(v) || 1)); }
  get page(): number { return this._page(); }

  @Input() set limit(v: number) { this._limit.set(Math.max(1, Number(v) || 20)); }
  get limit(): number { return this._limit(); }

  @Input() set total(v: number) { this._total.set(Math.max(0, Number(v) || 0)); }
  get total(): number { return this._total(); }

  @Input() set totalPages(v: number) { this._totalPages.set(Math.max(1, Number(v) || 1)); }
  get totalPages(): number { return Math.max(1, this._totalPages() || Math.ceil(this._total() / this._limit())); }

  @Output() pageChange = new EventEmitter<number>();
  @Output() limitChange = new EventEmitter<number>();

  readonly startItem = computed(() => (this._total() === 0 ? 0 : (this._page() - 1) * this._limit() + 1));
  readonly endItem = computed(() => Math.min(this._total(), this._page() * this._limit()));

  go(target: number): void {
    const clamped = Math.min(this.totalPages, Math.max(1, target));
    if (clamped !== this._page()) this.pageChange.emit(clamped);
  }
  onLimit(e: Event): void {
    const next = Number((e.target as HTMLSelectElement).value);
    if (next > 0 && next !== this._limit()) this.limitChange.emit(next);
  }
}
