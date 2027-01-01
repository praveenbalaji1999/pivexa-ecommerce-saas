import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StoreContextService } from '../../core/services/store-context.service';
import { StorefrontApiService } from '../../core/services/storefront-api.service';
import { StorefrontPaginationComponent } from '../../shared/components/pagination.component';
import { StatusPillComponent } from '../../shared/components/status-pill.component';
import { resolveProductImage } from '../../shared/utils/product-image.util';

@Component({
  selector: 'pvx-sf-orders',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink, StatusPillComponent, StorefrontPaginationComponent],
  template: `
    <div class="container">
      <div class="no-print">
        <span class="eyebrow">ORDER HISTORY</span>
        <h1>Your Orders, Invoices &amp; Live Tracking</h1>
        @if (notice()) { <div class="banner ok">{{ notice() }}</div> }
        @if (error()) { <div class="banner err">{{ error() }}</div> }
      </div>

      @if (invoiceOrder(); as inv) {
        <section class="invoice-card">
          <div class="inv-head">
            <div>
              <span class="eyebrow">TAX INVOICE</span>
              <h2>{{ store.branding()?.storeName || 'PIVEXA Store' }}</h2>
              @if (store.branding()?.supportPhone) { <p class="sub">Support: {{ store.branding()?.supportPhone }}</p> }
            </div>
            <div class="inv-right">
              <strong>{{ inv.orderNumber }}</strong>
              <span class="sub">{{ inv.createdAt | date: 'medium' }}</span>
              <span class="sub">Status: {{ inv.orderStatus }} · Payment: {{ inv.paymentStatus }}</span>
            </div>
          </div>

          <table class="inv-tbl">
            <thead><tr><th>Item</th><th>SKU</th><th>Qty</th><th>Unit Price</th><th>Tax</th><th>Total</th></tr></thead>
            <tbody>
              @for (item of inv.items || []; track item.id) {
                <tr>
                  <td><strong>{{ item.productNameSnapshot }}</strong></td>
                  <td><code>{{ item.skuSnapshot }}</code></td>
                  <td>{{ item.quantity }}</td>
                  <td>{{ item.unitPrice | currency: inv.currency : 'symbol' : '1.0-2' }}</td>
                  <td>{{ item.taxAmount | currency: inv.currency : 'symbol' : '1.0-2' }}</td>
                  <td><strong>{{ item.totalAmount | currency: inv.currency : 'symbol' : '1.0-2' }}</strong></td>
                </tr>
              }
            </tbody>
          </table>

          <div class="inv-totals">
            <div><span>Subtotal</span><span>{{ inv.subtotal | currency: inv.currency : 'symbol' : '1.0-2' }}</span></div>
            @if (+inv.discountAmount > 0) {
              <div class="disc"><span>Discount</span><span>-{{ inv.discountAmount | currency: inv.currency : 'symbol' : '1.0-2' }}</span></div>
            }
            <div><span>Tax (GST)</span><span>{{ inv.taxAmount | currency: inv.currency : 'symbol' : '1.0-2' }}</span></div>
            <div class="grand"><span>Grand Total</span><strong>{{ inv.totalAmount | currency: inv.currency : 'symbol' : '1.0-2' }}</strong></div>
          </div>

          <div class="inv-actions no-print">
            <button type="button" class="btn-solid" (click)="printInvoice()">Print / Save PDF Invoice</button>
            <button type="button" class="btn-outline" (click)="invoiceOrder.set(null)">Close Invoice</button>
          </div>
        </section>
      }

      @if (orders().length === 0) {
        <div class="empty no-print">
          <p>You haven't placed any orders yet.</p>
          <a routerLink="/catalog" class="btn-solid">Start Shopping</a>
        </div>
      } @else {
        <div class="no-print">
          @for (o of pagedOrders(); track o.id) {
            <article class="order-card">
              <div class="top">
                <div>
                  <div class="num">{{ o.orderNumber }}</div>
                  <div class="sub">Placed on {{ o.createdAt | date: 'medium' }}</div>
                </div>
                <div class="pills">
                  <pvx-sf-status-pill
                    [label]="o.orderStatus"
                    [variant]="o.orderStatus === 'DELIVERED' ? 'ok' : (o.orderStatus === 'CANCELLED' ? 'error' : 'warn')"
                  />
                  <pvx-sf-status-pill [label]="o.paymentStatus" [variant]="o.paymentStatus === 'PAID' ? 'ok' : 'neutral'" />
                </div>
              </div>

              @if (o.orderStatus !== 'CANCELLED') {
                <div class="stepper">
                  <div class="step done">Placed</div>
                  <div class="step" [class.done]="stepRank(o.orderStatus) >= 2">Confirmed</div>
                  <div class="step" [class.done]="stepRank(o.orderStatus) >= 3">Shipped</div>
                  <div class="step" [class.done]="stepRank(o.orderStatus) >= 4">Delivered</div>
                </div>
              }

              @if (o.items && o.items.length > 0) {
                <div class="items-list">
                  @for (i of o.items; track i.id) {
                    <div class="item-row">
                      <div class="item-left">
                        <img [src]="img(i.product)" [alt]="i.productNameSnapshot" class="ord-thumb" />
                        <span>{{ i.productNameSnapshot }} × {{ i.quantity }}</span>
                      </div>
                      <strong>{{ i.totalAmount | currency: o.currency : 'symbol' : '1.0-2' }}</strong>
                    </div>
                  }
                </div>
              }

              <div class="bottom">
                <div class="total">Total: <strong>{{ o.totalAmount | currency: o.currency : 'symbol' : '1.0-2' }}</strong></div>
                @if (o.trackingNumber) {
                  <div class="track">{{ o.carrier }} · Tracking: <code>{{ o.trackingNumber }}</code></div>
                }
                <div class="order-actions">
                  <button type="button" class="btn-outline" (click)="openInvoice(o)">Print Invoice</button>
                  @if (canCancel(o.orderStatus)) {
                    <button type="button" class="btn-cancel" [disabled]="cancellingId() === o.id" (click)="cancelOrder(o)">
                      {{ cancellingId() === o.id ? 'Cancelling...' : 'Cancel Order' }}
                    </button>
                  }
                </div>
              </div>
            </article>
          }
          <pvx-sf-pagination
            label="orders"
            [pageSizes]="[5, 10, 20]"
            [page]="page()"
            [limit]="limit()"
            [total]="orders().length"
            [totalPages]="totalPages()"
            (pageChange)="onPageChange($event)"
            (limitChange)="onLimitChange($event)"
          />
        </div>
      }
    </div>
  `,
  styles: [
    `
      .container { max-width: 1000px; margin: 0 auto; padding: 32px 24px; }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pvx-accent); }
      h1 { font-family: var(--pvx-font-serif); font-size: 32px; margin: 4px 0 22px; }
      .banner { padding: 12px 16px; border-radius: 10px; margin-bottom: 16px; font-size: 13.5px; font-weight: 600; }
      .banner.ok { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
      .banner.err { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
      .empty { background: #fff; border: 1px solid var(--pvx-border); border-radius: 16px; padding: 40px; text-align: center; }
      .order-card { background: #fff; border: 1px solid var(--pvx-border); border-radius: 18px; padding: 22px 24px; margin-bottom: 16px; }
      .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
      .num { font-size: 16px; font-weight: 700; }
      .sub { font-size: 12px; color: var(--pvx-muted); }
      .pills { display: flex; gap: 6px; }
      .stepper { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
      .step { text-align: center; padding: 8px; border-radius: 8px; background: #f1f5f9; color: #94a3b8; font-size: 12px; font-weight: 700; }
      .step.done { background: #dcfce7; color: #166534; }
      .items-list { background: #fafaf9; border: 1px solid var(--pvx-border); border-radius: 10px; padding: 10px 14px; margin-bottom: 14px; display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
      .item-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
      .item-left { display: flex; align-items: center; gap: 10px; }
      .ord-thumb { width: 38px; height: 46px; object-fit: cover; border-radius: 6px; border: 1px solid #e2e8f0; flex-shrink: 0; }
      .bottom { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; font-size: 14px; }
      .track { font-size: 12px; color: #475569; }
      .order-actions { display: flex; gap: 8px; }
      .btn-solid, .btn-outline, .btn-cancel { border-radius: 10px; padding: 8px 16px; font-size: 13px; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-block; font-family: inherit; }
      .btn-solid { background: var(--pvx-primary); color: #fff; border: none; }
      .btn-outline { background: #fff; color: var(--pvx-ink); border: 1px solid #cbd5e1; }
      .btn-cancel { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
      .btn-cancel:disabled { opacity: 0.5; cursor: not-allowed; }
      .invoice-card { background: #fff; border: 2px solid #0f172a; border-radius: 18px; padding: 28px; margin-bottom: 24px; }
      .inv-head { display: flex; justify-content: space-between; gap: 16px; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 16px; }
      .inv-head h2 { margin: 4px 0; font-family: var(--pvx-font-serif); }
      .inv-right { text-align: right; display: flex; flex-direction: column; gap: 4px; }
      .inv-tbl { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px; }
      .inv-tbl th, .inv-tbl td { text-align: left; padding: 9px 8px; border-bottom: 1px solid #e2e8f0; }
      .inv-totals { max-width: 260px; margin-left: auto; display: flex; flex-direction: column; gap: 5px; font-size: 13.5px; }
      .inv-totals > div { display: flex; justify-content: space-between; }
      .inv-totals .disc { color: #059669; font-weight: 600; }
      .inv-totals .grand { border-top: 2px solid #0f172a; padding-top: 8px; margin-top: 4px; font-size: 16px; }
      .inv-actions { display: flex; gap: 10px; justify-content: flex-end; margin-top: 18px; }
      @media print { .no-print { display: none !important; } .invoice-card { border: none; padding: 0; } }
    `,
  ],
})
export class OrdersPageComponent implements OnInit {
  readonly store = inject(StoreContextService);
  private readonly api = inject(StorefrontApiService);

  readonly orders = signal<any[]>([]);
  readonly page = signal(1);
  readonly limit = signal(5);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.orders().length / this.limit())));
  readonly pagedOrders = computed(() => {
    const start = (this.page() - 1) * this.limit();
    return this.orders().slice(start, start + this.limit());
  });
  readonly invoiceOrder = signal<any | null>(null);
  readonly cancellingId = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  img(p: any): string {
    return resolveProductImage(p);
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.listMyOrders().subscribe({ next: (list) => this.orders.set(list), error: () => {} });
  }

  onPageChange(p: number): void {
    this.page.set(p);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onLimitChange(l: number): void {
    this.limit.set(l);
    this.page.set(1);
  }

  canCancel(status: string): boolean {
    return ['NEW', 'PENDING', 'CONFIRMED', 'PROCESSING'].includes(status);
  }

  openInvoice(order: any): void {
    this.invoiceOrder.set(order);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  printInvoice(): void {
    if (typeof window !== 'undefined') window.print();
  }

  cancelOrder(order: any): void {
    this.cancellingId.set(order.id);
    this.notice.set(null);
    this.error.set(null);
    this.api.cancelMyOrder(order.id, 'Cancelled by customer').subscribe({
      next: () => {
        this.cancellingId.set(null);
        this.notice.set(`Order ${order.orderNumber} has been cancelled and items were restocked.`);
        this.load();
      },
      error: (err) => {
        this.cancellingId.set(null);
        this.error.set(err?.error?.error?.message || 'Unable to cancel this order.');
      },
    });
  }

  stepRank(status: string): number {
    if (status === 'DELIVERED') return 4;
    if (status === 'SHIPPED') return 3;
    if (status === 'CONFIRMED' || status === 'PROCESSING') return 2;
    return 1;
  }
}
