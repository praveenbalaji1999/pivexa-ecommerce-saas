import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { PaginationBarComponent } from '../../shared/components/pagination-bar.component';
import { PivexaModalService } from '../../shared/components/pivexa-modal.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';
import { colourHex, resolveProductThumb } from '../../shared/utils/media.util';

@Component({
  selector: 'pvx-ta-inventory',
  standalone: true,
  imports: [FormsModule, MatCardModule, MatButtonModule, StatusPillComponent, PaginationBarComponent],
  template: `
    <div class="head">
      <div>
        <h1>Inventory &amp; Stock Management</h1>
        <p>Track on-hand, reserved, and available stock per product &amp; colour/size variant with live thumbnails.</p>
      </div>
      <div class="tools">
        <input
          type="search"
          class="search-inp"
          [(ngModel)]="searchTerm"
          (keyup.enter)="onSearch()"
          placeholder="Search product, SKU, colour, size..."
        />
        <button type="button" class="tab-btn" [class.active]="lowStockOnly()" (click)="toggleLowStock()">
          {{ lowStockOnly() ? 'Showing Low Stock' : 'Filter Low Stock' }}
        </button>
        <button type="button" class="tab-btn" (click)="onSearch()">Search</button>
      </div>
    </div>
    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }
    <mat-card class="panel">
      @if (rows().length === 0) {
        <p class="empty">No matching inventory records found.</p>
      } @else {
        <table class="tbl">
          <thead>
            <tr>
              <th>Product &amp; Variant</th>
              <th>SKU</th>
              <th>On Hand</th>
              <th>Reserved</th>
              <th>Available</th>
              <th>Alert</th>
              <th>Quick Adjust</th>
            </tr>
          </thead>
          <tbody>
            @for (r of rows(); track r.id) {
              <tr>
                <td>
                  <div class="prod-cell">
                    @if (thumb(r.product); as src) {
                      <img [src]="src" [alt]="r.product?.name" class="thumb" />
                    } @else {
                      <span class="thumb-ph">{{ (r.product?.name || 'P').slice(0, 1).toUpperCase() }}</span>
                    }
                    <div>
                      <strong>{{ r.product?.name }}</strong>
                      @if (r.variant) {
                        <div class="var-line">
                          @if (r.variant.colour) {
                            <span class="swatch" [style.background]="swatch(r.variant.colour)"></span>
                            <span>{{ r.variant.colour }}</span>
                          }
                          @if (r.variant.size) {
                            <span class="size-tag">Size {{ r.variant.size }}</span>
                          }
                        </div>
                      }
                    </div>
                  </div>
                </td>
                <td><code>{{ r.variant?.sku || r.product?.sku }}</code></td>
                <td>{{ r.onHandQty }}</td>
                <td>{{ r.reservedQty }}</td>
                <td><strong>{{ r.availableQty }}</strong></td>
                <td><pvx-ta-status-pill [label]="r.availableQty <= 0 ? 'OUT OF STOCK' : (r.isLowStock ? 'LOW STOCK' : 'OK')" [variant]="r.availableQty <= 0 || r.isLowStock ? 'error' : 'ok'" /></td>
                <td class="actions">
                  <button mat-stroked-button (click)="adjust(r.id, 'STOCK_IN')">+ Stock In</button>
                  <button mat-stroked-button (click)="adjust(r.id, 'STOCK_OUT')">- Stock Out</button>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <pvx-ta-pagination
          label="stock items"
          [page]="page()"
          [limit]="limit()"
          [total]="total()"
          [totalPages]="totalPages()"
          (pageChange)="onPageChange($event)"
          (limitChange)="onLimitChange($event)"
        />
      }
    </mat-card>
  `,
  styles: [
    `
      .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 14px; flex-wrap: wrap; margin-bottom: 16px; }
      .head h1 { margin: 0 0 4px; font-size: 24px; }
      .head p { margin: 0; color: #475569; font-size: 14px; }
      .tools { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
      .search-inp { border: 1px solid #cbd5e1; border-radius: 9px; padding: 7px 12px; font-size: 13px; min-width: 220px; font-family: inherit; }
      .tab-btn { border: 1px solid #cbd5e1; background: #fff; border-radius: 9px; padding: 7px 12px; font-size: 12.5px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .tab-btn.active { background: #b91c1c; color: #fff; border-color: #b91c1c; }
      .banner { padding: 10px 14px; border-radius: 8px; margin-bottom: 12px; font-size: 13px; }
      .banner.ok { background: #dcfce7; color: #166534; }
      .banner.err { background: #fee2e2; color: #991b1b; }
      .panel { padding: 20px; }
      .prod-cell { display: flex; align-items: center; gap: 10px; }
      .thumb { width: 42px; height: 50px; object-fit: cover; border-radius: 8px; border: 1px solid #e2e8f0; flex-shrink: 0; }
      .thumb-ph { width: 42px; height: 50px; border-radius: 8px; background: #f1f5f9; color: #64748b; font-weight: 800; display: grid; place-items: center; flex-shrink: 0; }
      .var-line { display: flex; align-items: center; gap: 6px; margin-top: 3px; font-size: 12px; color: #475569; }
      .swatch { width: 12px; height: 12px; border-radius: 50%; border: 1px solid rgba(15, 23, 42, 0.25); display: inline-block; }
      .size-tag { background: #f1f5f9; padding: 1px 6px; border-radius: 5px; font-weight: 700; font-size: 11px; }
      .actions { display: flex; gap: 6px; }
      .empty { color: #64748b; font-size: 13px; }
    `,
  ],
})
export class InventoryPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly modal = inject(PivexaModalService);
  readonly rows = signal<any[]>([]);
  readonly page = signal(1);
  readonly limit = signal(15);
  readonly total = signal(0);
  readonly totalPages = signal(1);
  readonly lowStockOnly = signal(false);
  searchTerm = '';
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  thumb(p: any): string | null {
    return resolveProductThumb(p);
  }
  swatch(c?: string): string {
    return colourHex(c);
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.listInventoryPaginated(this.page(), this.limit(), this.searchTerm.trim(), this.lowStockOnly()).subscribe({
      next: (r) => {
        this.rows.set(r.items);
        this.total.set(r.total);
        this.totalPages.set(r.totalPages);
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to load inventory.'),
    });
  }

  onSearch(): void {
    this.page.set(1);
    this.load();
  }

  toggleLowStock(): void {
    this.lowStockOnly.set(!this.lowStockOnly());
    this.page.set(1);
    this.load();
  }

  onPageChange(p: number): void {
    this.page.set(p);
    this.load();
  }

  onLimitChange(l: number): void {
    this.limit.set(l);
    this.page.set(1);
    this.load();
  }

  async adjust(inventoryBalanceId: string, type: 'STOCK_IN' | 'STOCK_OUT'): Promise<void> {
    const isIn = type === 'STOCK_IN';
    const res = await this.modal.open({
      eyebrow: 'INVENTORY ADJUSTMENT',
      title: isIn ? 'Add Stock (Stock In)' : 'Remove Stock (Stock Out)',
      subtitle: isIn
        ? 'Increase live stock immediately across both your Online Storefront and Shop Counter POS.'
        : 'Deduct damaged, returned, or adjusted stock units from live availability.',
      tone: isIn ? 'success' : 'warning',
      confirmText: isIn ? 'Add Stock' : 'Deduct Stock',
      fields: [
        {
          key: 'quantity',
          label: 'Quantity (Units)',
          type: 'number',
          required: true,
          min: 1,
          defaultValue: 5,
        },
        {
          key: 'note',
          label: 'Adjustment Note (Optional)',
          type: 'text',
          defaultValue: isIn ? 'Wholesale restock' : 'Manual stock out',
          placeholder: 'e.g. New wholesale batch received',
        },
      ],
    });
    if (!res) return;
    const quantity = Number(res['quantity']);
    if (!Number.isInteger(quantity) || quantity <= 0) return;
    this.api.adjustStock({ inventoryBalanceId, type, quantity, note: res['note'] || `Manual ${type}` }).subscribe({
      next: () => {
        this.feedback.set(`Stock updated (${type} ${quantity}).`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Stock adjustment failed.'),
    });
  }
}
