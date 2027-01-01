import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';

@Component({
  selector: 'pvx-ta-inventory',
  standalone: true,
  imports: [MatCardModule, MatButtonModule, StatusPillComponent],
  template: `
    <div class="head"><h1>Inventory & Stock Management</h1><p>Track on-hand, reserved, and available stock with low-stock alerts.</p></div>
    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }
    <mat-card class="panel">
      @if (rows().length === 0) {
        <p class="empty">No inventory records yet. Add products to initialize stock balances.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>Product / SKU</th><th>On Hand</th><th>Reserved</th><th>Available</th><th>Alert</th><th>Quick Adjust</th></tr></thead>
          <tbody>
            @for (r of rows(); track r.id) {
              <tr>
                <td><strong>{{ r.product?.name }}</strong><div class="sub">{{ r.variant?.sku || r.product?.sku }}</div></td>
                <td>{{ r.onHandQty }}</td>
                <td>{{ r.reservedQty }}</td>
                <td><strong>{{ r.availableQty }}</strong></td>
                <td><pvx-ta-status-pill [label]="r.isLowStock ? 'LOW STOCK' : 'OK'" [variant]="r.isLowStock ? 'error' : 'ok'" /></td>
                <td class="actions">
                  <button mat-stroked-button (click)="adjust(r.id, 'STOCK_IN')">+ Stock In</button>
                  <button mat-stroked-button (click)="adjust(r.id, 'STOCK_OUT')">- Stock Out</button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </mat-card>
  `,
  styles: [
    `
      .head { margin-bottom: 16px; }
      .head h1 { margin: 0 0 4px; font-size: 24px; }
      .head p { margin: 0; color: #475569; font-size: 14px; }
      .banner { padding: 10px 14px; border-radius: 8px; margin-bottom: 12px; font-size: 13px; }
      .banner.ok { background: #dcfce7; color: #166534; }
      .banner.err { background: #fee2e2; color: #991b1b; }
      .panel { padding: 20px; }
      .tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
      .tbl th, .tbl td { text-align: left; padding: 9px 8px; border-bottom: 1px solid #e2e8f0; }
      .sub { font-size: 12px; color: #64748b; }
      .actions { display: flex; gap: 6px; }
      .empty { color: #64748b; font-size: 13px; }
    `,
  ],
})
export class InventoryPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  readonly rows = signal<any[]>([]);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.listInventory().subscribe({
      next: (r) => this.rows.set(r),
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to load inventory.'),
    });
  }

  adjust(inventoryBalanceId: string, type: 'STOCK_IN' | 'STOCK_OUT'): void {
    const qtyStr = window.prompt(`Enter quantity for ${type}:`, '5');
    const quantity = Number(qtyStr);
    if (!Number.isInteger(quantity) || quantity <= 0) return;
    this.api.adjustStock({ inventoryBalanceId, type, quantity, note: `Manual ${type}` }).subscribe({
      next: () => {
        this.feedback.set(`Stock updated (${type} ${quantity}).`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Stock adjustment failed.'),
    });
  }
}
