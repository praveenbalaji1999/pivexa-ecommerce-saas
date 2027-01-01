import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';

@Component({
  selector: 'pvx-ta-orders',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, MatCardModule, MatButtonModule, StatusPillComponent],
  template: `
    <div class="head">
      <div>
        <h1>Orders, Fulfilment &amp; Refunds</h1>
        <p>Filter Online Website orders vs. Offline In-Store POS bills, dispatch shipments, and process refunds.</p>
      </div>
      <div class="tabs">
        <button type="button" [class.active]="filter() === 'ALL'" (click)="filter.set('ALL')">All ({{ orders().length }})</button>
        <button type="button" [class.active]="filter() === 'ONLINE'" (click)="filter.set('ONLINE')">Online ({{ onlineCount() }})</button>
        <button type="button" [class.active]="filter() === 'OFFLINE'" (click)="filter.set('OFFLINE')">Offline POS ({{ offlineCount() }})</button>
      </div>
    </div>
    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }
    <mat-card class="panel">
      @if (filteredOrders().length === 0) {
        <p class="empty">No orders found for this channel yet.</p>
      } @else {
        <table class="tbl">
          <thead>
            <tr>
              <th>Order / Bill #</th>
              <th>Sale Type</th>
              <th>Customer</th>
              <th>Total</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (o of filteredOrders(); track o.id) {
              <tr>
                <td><code>{{ o.orderNumber }}</code></td>
                <td>
                  <span class="ch-badge" [class.ch-pos]="isOfflinePos(o)" [class.ch-online]="!isOfflinePos(o)">
                    {{ isOfflinePos(o) ? 'OFFLINE (STORE POS)' : 'ONLINE SALE' }}
                  </span>
                </td>
                <td>{{ o.customer?.fullName || '-' }}</td>
                <td><strong>{{ o.totalAmount | currency: o.currency : 'symbol' : '1.0-2' }}</strong></td>
                <td><pvx-ta-status-pill [label]="o.orderStatus" [variant]="o.orderStatus === 'DELIVERED' ? 'ok' : (o.orderStatus === 'CANCELLED' ? 'error' : 'warn')" /></td>
                <td><pvx-ta-status-pill [label]="o.paymentStatus" [variant]="o.paymentStatus === 'PAID' ? 'ok' : 'neutral'" /></td>
                <td>{{ o.createdAt | date: 'short' }}</td>
                <td class="actions">
                  @if (!isOfflinePos(o) && o.orderStatus !== 'CANCELLED' && o.orderStatus !== 'DELIVERED') {
                    <button mat-stroked-button (click)="ship(o.id)">Ship</button>
                    <button mat-stroked-button (click)="setStatus(o.id, 'DELIVERED')">Deliver</button>
                  }
                  <button mat-button color="warn" (click)="refund(o)">Refund</button>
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
      .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 14px; flex-wrap: wrap; margin-bottom: 16px; }
      .head h1 { margin: 0 0 4px; font-size: 24px; }
      .head p { margin: 0; color: #475569; font-size: 14px; }
      .tabs { display: flex; gap: 6px; }
      .tabs button { border: 1px solid #cbd5e1; background: #fff; border-radius: 9px; padding: 7px 13px; font-size: 12.5px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .tabs button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
      .ch-badge { font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; white-space: nowrap; }
      .ch-online { background: #eef2ff; color: #4338ca; }
      .ch-pos { background: #ecfdf5; color: #047857; }
      .banner { padding: 10px 14px; border-radius: 8px; margin-bottom: 12px; font-size: 13px; }
      .banner.ok { background: #dcfce7; color: #166534; }
      .banner.err { background: #fee2e2; color: #991b1b; }
      .panel { padding: 20px; }
      .actions { display: flex; gap: 6px; }
      .empty { color: #64748b; font-size: 13px; }
    `,
  ],
})
export class OrdersPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  readonly orders = signal<any[]>([]);
  readonly filter = signal<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly onlineCount = computed(() => this.orders().filter((o) => !this.isOfflinePos(o)).length);
  readonly offlineCount = computed(() => this.orders().filter((o) => this.isOfflinePos(o)).length);
  readonly filteredOrders = computed(() => {
    const f = this.filter();
    if (f === 'ONLINE') return this.orders().filter((o) => !this.isOfflinePos(o));
    if (f === 'OFFLINE') return this.orders().filter((o) => this.isOfflinePos(o));
    return this.orders();
  });

  isOfflinePos(o: any): boolean {
    return String(o?.orderNumber || '').startsWith('POS-');
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.listOrders().subscribe({
      next: (r) => this.orders.set(r.items),
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to load orders.'),
    });
  }

  ship(orderId: string): void {
    const carrier = window.prompt('Carrier name:', 'Delhivery');
    const tracking = window.prompt('Tracking number:');
    if (!carrier || !tracking) return;
    this.api.shipOrder(orderId, carrier, tracking).subscribe({
      next: () => {
        this.feedback.set('Order marked SHIPPED.');
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to ship order.'),
    });
  }

  setStatus(orderId: string, status: string): void {
    this.api.updateOrderStatus(orderId, status).subscribe({
      next: () => {
        this.feedback.set(`Order updated to ${status}.`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Status update failed.'),
    });
  }

  refund(order: any): void {
    const amount = Number(window.prompt(`Refund amount (max ${order.totalAmount}):`, String(order.totalAmount)));
    const reason = window.prompt('Refund reason (min 5 chars):', 'Customer return');
    if (!amount || !reason || reason.length < 5) return;
    this.api.createRefund(order.id, amount, reason).subscribe({
      next: () => {
        this.feedback.set('Refund processed.');
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Refund failed.'),
    });
  }
}
