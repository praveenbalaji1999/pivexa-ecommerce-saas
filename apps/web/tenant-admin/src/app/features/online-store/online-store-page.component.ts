import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { TenantAuthService } from '../../core/services/tenant-auth.service';
import { TenantRealtimeService } from '../../core/services/tenant-realtime.service';
import { PaginationBarComponent } from '../../shared/components/pagination-bar.component';
import { PivexaModalService } from '../../shared/components/pivexa-modal.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';
import { resolveProductThumb } from '../../shared/utils/media.util';
import { openWhatsAppBill } from '../../shared/utils/whatsapp.util';

@Component({
  selector: 'pvx-ta-online-store',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink, StatusPillComponent, PaginationBarComponent],
  template: `
    <section class="hero">
      <div>
        <div class="badge-row">
          <span class="eyebrow">ONLINE STOREFRONT &amp; MOBILE APP</span>
          <span class="live-chip" [class.off]="!realtime.connected()">
            <span class="dot"></span>
            {{ realtime.connected() ? 'REAL-TIME SYNC ACTIVE' : 'CONNECTING...' }}
          </span>
        </div>
        <h1>Online Store Sales &amp; Fulfilment</h1>
        <p>Track website &amp; mobile app orders (<code>ORD-*</code>), dispatch deliveries, and monitor online revenue separately from counter POS.</p>
      </div>
      <div class="hero-actions">
        <a [href]="storefrontUrl()" target="_blank" rel="noopener" class="btn-primary">Open Live Storefront ↗</a>
        <a routerLink="/customers" class="btn-ghost">Coupons &amp; Shoppers</a>
        <a routerLink="/settings" class="btn-ghost">Store Theme &amp; Payments</a>
      </div>
    </section>

    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }

    <div class="kpi-grid">
      <article class="kpi kpi-indigo">
        <span>Online Store Revenue</span>
        <strong>{{ onlineRevenue() | currency: currency() : 'symbol' : '1.0-0' }}</strong>
        <small>Excludes cancelled &amp; refunded orders</small>
      </article>
      <article class="kpi kpi-amber">
        <span>To Pack / Dispatch</span>
        <strong>{{ toDispatchCount() }}</strong>
        <small>New, confirmed &amp; processing web orders</small>
      </article>
      <article class="kpi kpi-sky">
        <span>Shipped in Transit</span>
        <strong>{{ shippedCount() }}</strong>
        <small>With courier tracking assigned</small>
      </article>
      <article class="kpi kpi-emerald">
        <span>Delivered Online</span>
        <strong>{{ deliveredCount() }}</strong>
        <small>Completed web &amp; mobile orders</small>
      </article>
    </div>

    @if (invoice(); as inv) {
      <section class="invoice-card">
        <div class="inv-head">
          <div>
            <span class="eyebrow dark">ONLINE ORDER PACKING SLIP &amp; TAX INVOICE</span>
            <h2>{{ storeName() }}</h2>
          </div>
          <div class="inv-right">
            <strong>{{ inv.orderNumber }}</strong>
            <span>{{ inv.createdAt | date: 'medium' }}</span>
          </div>
        </div>
        <div class="inv-meta">
          <div><strong>Customer:</strong> {{ inv.customer?.fullName || 'Online Shopper' }}</div>
          @if (inv.customer?.email) { <div><strong>Email:</strong> {{ inv.customer.email }}</div> }
          @if (inv.shippingAddressJson?.line1) {
            <div>
              <strong>Ship To:</strong>
              {{ inv.shippingAddressJson.line1 }}, {{ inv.shippingAddressJson.city }}, {{ inv.shippingAddressJson.state }}
            </div>
          }
        </div>
        <table class="tbl">
          <thead><tr><th>Item</th><th>SKU</th><th>Qty</th><th>Rate</th><th>Tax</th><th>Total</th></tr></thead>
          <tbody>
            @for (it of inv.items || []; track it.id) {
              <tr>
                <td><strong>{{ it.productNameSnapshot }}</strong></td>
                <td><code>{{ it.skuSnapshot }}</code></td>
                <td>{{ it.quantity }}</td>
                <td>{{ it.unitPrice | currency: inv.currency : 'symbol' : '1.0-2' }}</td>
                <td>{{ it.taxAmount | currency: inv.currency : 'symbol' : '1.0-2' }}</td>
                <td><strong>{{ it.totalAmount | currency: inv.currency : 'symbol' : '1.0-2' }}</strong></td>
              </tr>
            }
          </tbody>
        </table>
        <div class="inv-foot">
          <strong>Grand Total: {{ inv.totalAmount | currency: inv.currency : 'symbol' : '1.0-2' }}</strong>
          <div class="inv-btns no-print">
            <button type="button" class="btn-dark" (click)="printInvoice()">Print / Save PDF</button>
            <button type="button" class="btn-wa" (click)="shareInvoiceOnWhatsApp(inv)">WhatsApp</button>
            <button type="button" class="btn-light" (click)="invoice.set(null)">Close</button>
          </div>
        </div>
      </section>
    }

    <section class="panel no-print">
      <div class="panel-head">
        <div>
          <h2>Online Customer Orders ({{ visibleOrders().length }})</h2>
          <span>Only orders placed on your Customer Website or Flutter Mobile App</span>
        </div>
        <div class="status-tabs">
          <button type="button" [class.active]="statusFilter() === 'ALL'" (click)="statusFilter.set('ALL')">All</button>
          <button type="button" [class.active]="statusFilter() === 'OPEN'" (click)="statusFilter.set('OPEN')">To Dispatch ({{ toDispatchCount() }})</button>
          <button type="button" [class.active]="statusFilter() === 'SHIPPED'" (click)="statusFilter.set('SHIPPED')">Shipped</button>
          <button type="button" [class.active]="statusFilter() === 'DELIVERED'" (click)="statusFilter.set('DELIVERED')">Delivered</button>
          <button type="button" [class.active]="statusFilter() === 'CANCELLED'" (click)="statusFilter.set('CANCELLED')">Cancelled</button>
        </div>
      </div>

      @if (visibleOrders().length === 0) {
        <div class="empty-box">
          <strong>No online orders in this view</strong>
          <p>Share your live storefront link with customers — orders will appear here instantly in real time.</p>
          <a [href]="storefrontUrl()" target="_blank" rel="noopener" class="btn-dark">Visit Online Storefront ↗</a>
        </div>
      } @else {
        <table class="tbl">
          <thead>
            <tr>
              <th>Online Order #</th>
              <th>Customer</th>
              <th>Items</th>
              <th>Total</th>
              <th>Order Status</th>
              <th>Payment</th>
              <th>Date</th>
              <th>Fulfilment Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (o of visibleOrders(); track o.id) {
              <tr>
                <td><code class="ord-code">{{ o.orderNumber }}</code></td>
                <td>
                  <strong>{{ o.customer?.fullName || 'Online Shopper' }}</strong>
                  @if (o.customer?.email) { <div class="sub">{{ o.customer.email }}</div> }
                </td>
                <td>
                  <div class="item-thumbs">
                    @for (it of (o.items || []).slice(0, 3); track it.id) {
                      @if (thumb(it.product); as src) {
                        <img [src]="src" [alt]="it.productNameSnapshot" class="mini-thumb" />
                      }
                    }
                    <span>{{ o._count?.items || o.items?.length || 1 }}</span>
                  </div>
                </td>
                <td><strong>{{ o.totalAmount | currency: o.currency : 'symbol' : '1.0-2' }}</strong></td>
                <td>
                  <pvx-ta-status-pill
                    [label]="o.orderStatus"
                    [variant]="o.orderStatus === 'DELIVERED' ? 'ok' : (o.orderStatus === 'CANCELLED' ? 'error' : 'warn')"
                  />
                </td>
                <td><pvx-ta-status-pill [label]="o.paymentStatus" [variant]="o.paymentStatus === 'PAID' ? 'ok' : 'neutral'" /></td>
                <td class="sub">{{ o.createdAt | date: 'short' }}</td>
                <td>
                  <div class="row-btns">
                    <button type="button" class="act-btn" (click)="openInvoice(o.id)">Invoice</button>
                    <button type="button" class="act-btn wa" (click)="shareOrderOnWhatsApp(o.id)">WhatsApp</button>
                    @if (o.orderStatus !== 'SHIPPED' && o.orderStatus !== 'DELIVERED' && o.orderStatus !== 'CANCELLED') {
                      <button type="button" class="act-btn primary" (click)="ship(o.id)">Ship</button>
                    }
                    @if (o.orderStatus !== 'DELIVERED' && o.orderStatus !== 'CANCELLED') {
                      <button type="button" class="act-btn ok" (click)="markDelivered(o.id)">Deliver</button>
                    }
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <pvx-ta-pagination
          label="online orders"
          [page]="page()"
          [limit]="limit()"
          [total]="totalOrders()"
          [totalPages]="totalPages()"
          (pageChange)="onPageChange($event)"
          (limitChange)="onLimitChange($event)"
        />
      }
    </section>
  `,
  styles: [
    `
      .hero {
        background: radial-gradient(circle at 85% 20%, rgba(99, 102, 241, 0.35), transparent 50%),
          linear-gradient(135deg, #0b1120 0%, #1e1b4b 100%);
        color: #ffffff;
        border-radius: 20px;
        padding: 26px 30px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 20px;
        flex-wrap: wrap;
        margin-bottom: 20px;
      }
      .badge-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .eyebrow { font-size: 10.5px; font-weight: 800; letter-spacing: 0.14em; color: #a5b4fc; }
      .eyebrow.dark { color: #4f46e5; }
      .live-chip { display: inline-flex; align-items: center; gap: 6px; background: rgba(16, 185, 129, 0.18); border: 1px solid rgba(110, 231, 183, 0.35); color: #6ee7b7; font-size: 10px; font-weight: 800; padding: 3px 9px; border-radius: 999px; }
      .live-chip.off { background: rgba(255, 255, 255, 0.1); color: #cbd5e1; border-color: rgba(255, 255, 255, 0.2); }
      .dot { width: 6px; height: 6px; border-radius: 50%; background: #10b981; }
      .hero h1 { margin: 6px 0 4px; font-size: 26px; font-weight: 800; }
      .hero p { margin: 0; font-size: 13.5px; color: #cbd5e1; }
      .hero p code { background: rgba(255, 255, 255, 0.14); padding: 1px 6px; border-radius: 5px; color: #fff; }
      .hero-actions { display: flex; gap: 10px; flex-wrap: wrap; }
      .btn-primary { background: #6366f1; color: #fff; text-decoration: none; padding: 10px 18px; border-radius: 11px; font-size: 13.5px; font-weight: 700; }
      .btn-ghost { background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.18); color: #fff; text-decoration: none; padding: 10px 14px; border-radius: 11px; font-size: 13px; font-weight: 600; }

      .banner { padding: 11px 15px; border-radius: 10px; margin-bottom: 14px; font-size: 13.5px; font-weight: 600; }
      .banner.ok { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
      .banner.err { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }

      .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(215px, 1fr)); gap: 14px; margin-bottom: 20px; }
      .kpi { background: #fff; border: 1px solid var(--pvx-border); border-radius: 16px; padding: 18px 20px; display: flex; flex-direction: column; gap: 5px; border-top: 3px solid #4f46e5; }
      .kpi-amber { border-top-color: #d97706; }
      .kpi-sky { border-top-color: #0284c7; }
      .kpi-emerald { border-top-color: #059669; }
      .kpi span { font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
      .kpi strong { font-size: 26px; font-weight: 800; color: #0f172a; }
      .kpi small { font-size: 12px; color: #64748b; }

      .panel, .invoice-card { background: #fff; border: 1px solid var(--pvx-border); border-radius: 18px; padding: 22px; margin-bottom: 20px; }
      .invoice-card { border: 2px solid #0f172a; }
      .inv-head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 12px; }
      .inv-head h2 { margin: 4px 0 0; font-size: 20px; }
      .inv-right { text-align: right; display: flex; flex-direction: column; gap: 2px; font-size: 12.5px; color: #64748b; }
      .inv-right strong { font-size: 15px; color: #0f172a; }
      .inv-meta { display: flex; flex-wrap: wrap; gap: 16px; font-size: 13px; background: #f8fafc; padding: 10px 14px; border-radius: 10px; margin-bottom: 14px; }
      .inv-foot { display: flex; justify-content: space-between; align-items: center; margin-top: 16px; padding-top: 12px; border-top: 2px solid #0f172a; }
      .inv-btns { display: flex; gap: 8px; }

      .panel-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
      .panel-head h2 { margin: 0 0 2px; font-size: 17px; font-weight: 700; }
      .panel-head span { font-size: 12.5px; color: #64748b; }
      .status-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
      .status-tabs button { border: 1px solid #cbd5e1; background: #fff; border-radius: 9px; padding: 6px 12px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .status-tabs button.active { background: #0f172a; color: #fff; border-color: #0f172a; }

      .ord-code { background: #eef2ff; color: #4338ca; padding: 3px 8px; border-radius: 6px; font-weight: 700; font-size: 12px; }
      .sub { font-size: 12px; color: #64748b; }
      .item-thumbs { display: flex; align-items: center; gap: 5px; }
      .mini-thumb { width: 30px; height: 36px; object-fit: cover; border-radius: 6px; border: 1px solid #e2e8f0; }
      .row-btns { display: flex; gap: 6px; flex-wrap: wrap; }
      .act-btn { border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 8px; padding: 5px 10px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .act-btn.primary { background: #4f46e5; color: #fff; border-color: #4f46e5; }
      .act-btn.ok { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
      .act-btn.wa { background: #f0fdf4; color: #15803d; border-color: #86efac; }
      .btn-wa { background: #16a34a; color: #fff; border: none; border-radius: 10px; padding: 9px 16px; font-size: 13px; font-weight: 700; cursor: pointer; }
      .btn-dark { background: #0f172a; color: #fff; border: none; border-radius: 10px; padding: 9px 16px; font-size: 13px; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-block; }
      .btn-light { background: #fff; color: #0f172a; border: 1px solid #cbd5e1; border-radius: 10px; padding: 9px 16px; font-size: 13px; font-weight: 700; cursor: pointer; }
      .empty-box { text-align: center; padding: 34px 16px; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 14px; }
      .empty-box strong { display: block; font-size: 15px; margin-bottom: 4px; }
      .empty-box p { margin: 0 0 14px; font-size: 13px; color: #64748b; }
      @media print { .no-print, .hero, .kpi-grid, .banner { display: none !important; } .invoice-card { border: none; padding: 0; } }
    `,
  ],
})
export class OnlineStorePageComponent implements OnInit, OnDestroy {
  private readonly api = inject(TenantAdminApiService);
  private readonly auth = inject(TenantAuthService);
  private readonly modal = inject(PivexaModalService);
  readonly realtime = inject(TenantRealtimeService);
  private sub?: Subscription;

  readonly orders = signal<any[]>([]);
  readonly page = signal(1);
  readonly limit = signal(15);
  readonly totalOrders = signal(0);
  readonly totalPages = signal(1);
  readonly currency = signal('INR');
  readonly statusFilter = signal<'ALL' | 'OPEN' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED'>('ALL');
  readonly invoice = signal<any | null>(null);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly onlineRevenue = computed(() =>
    this.orders()
      .filter((o) => o.orderStatus !== 'CANCELLED' && o.orderStatus !== 'REFUNDED')
      .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0),
  );
  readonly toDispatchCount = computed(() =>
    this.orders().filter((o) => ['NEW', 'PENDING', 'CONFIRMED', 'PROCESSING'].includes(o.orderStatus)).length,
  );
  readonly shippedCount = computed(() => this.orders().filter((o) => o.orderStatus === 'SHIPPED').length);
  readonly deliveredCount = computed(() => this.orders().filter((o) => o.orderStatus === 'DELIVERED').length);

  readonly visibleOrders = computed(() => {
    const f = this.statusFilter();
    if (f === 'OPEN') return this.orders().filter((o) => ['NEW', 'PENDING', 'CONFIRMED', 'PROCESSING'].includes(o.orderStatus));
    if (f === 'SHIPPED') return this.orders().filter((o) => o.orderStatus === 'SHIPPED');
    if (f === 'DELIVERED') return this.orders().filter((o) => o.orderStatus === 'DELIVERED');
    if (f === 'CANCELLED') return this.orders().filter((o) => o.orderStatus === 'CANCELLED');
    return this.orders();
  });

  thumb(p: any): string | null {
    return resolveProductThumb(p);
  }

  storeName(): string {
    return this.auth.user()?.memberships?.[0]?.businessName || 'Online Store';
  }

  storefrontUrl(): string {
    const slug = this.auth.user()?.memberships?.[0]?.slug;
    if (typeof window !== 'undefined') {
      const host = window.location.hostname.toLowerCase();
      if (host !== 'localhost' && host !== '127.0.0.1' && slug) {
        const baseDomain = host.replace(/^app\./, '');
        return `${window.location.protocol}//${slug}.${baseDomain}`;
      }
    }
    return slug ? `http://localhost:4202/?store=${encodeURIComponent(slug + '.pivexa.local')}` : 'http://localhost:4202';
  }

  ngOnInit(): void {
    this.load();
    this.realtime.connect();
    this.sub = this.realtime.events$.subscribe((evt) => {
      if (evt.type === 'ORDER_CREATED' || evt.type === 'ORDER_STATUS_UPDATED') {
        this.load();
        if (evt.type === 'ORDER_CREATED' && evt.orderNumber) {
          this.feedback.set(`⚡ New Online Order Received: ${evt.orderNumber}`);
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.realtime.disconnect();
  }

  load(): void {
    this.api.listOrders({ channel: 'ONLINE', page: this.page(), limit: this.limit() }).subscribe({
      next: (r) => {
        const onlineOnly = r.items || [];
        this.orders.set(onlineOnly);
        this.totalOrders.set(r.total);
        this.totalPages.set(r.totalPages);
        if (onlineOnly[0]?.currency) this.currency.set(onlineOnly[0].currency);
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to load online orders.'),
    });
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

  openInvoice(orderId: string): void {
    this.api.getOrderDetail(orderId).subscribe({
      next: (detail) => {
        this.invoice.set(detail);
        if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
      },
      error: () => this.error.set('Could not load order invoice.'),
    });
  }

  printInvoice(): void {
    if (typeof window !== 'undefined') window.print();
  }

  shareInvoiceOnWhatsApp(order: any): void {
    openWhatsAppBill({
      storeName: this.storeName(),
      orderNumber: order.orderNumber,
      channel: 'ONLINE',
      customerName: order.customer?.fullName || order.shippingAddressJson?.recipientName,
      customerPhone: order.customer?.phone || order.shippingAddressJson?.phone,
      currency: order.currency || this.currency(),
      createdAt: order.createdAt,
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      trackingNumber: order.trackingNumber,
      shippingCarrier: order.shippingCarrier,
      subtotal: order.subtotalAmount,
      discountAmount: order.discountAmount,
      taxAmount: order.taxAmount,
      totalAmount: order.totalAmount,
      items: order.items || [],
    });
  }

  shareOrderOnWhatsApp(orderId: string): void {
    this.api.getOrderDetail(orderId).subscribe({
      next: (detail) => this.shareInvoiceOnWhatsApp(detail),
      error: () => this.error.set('Could not load order details for WhatsApp share.'),
    });
  }

  async ship(orderId: string): Promise<void> {
    const res = await this.modal.open({
      eyebrow: 'ONLINE DISPATCH',
      title: 'Dispatch Online Shipment',
      subtitle: 'Enter courier carrier and tracking number to ship this online order.',
      tone: 'info',
      confirmText: 'Mark as Shipped',
      fields: [
        {
          key: 'carrier',
          label: 'Courier / Carrier Name',
          type: 'text',
          required: true,
          defaultValue: 'Delhivery',
          placeholder: 'e.g. Delhivery, BlueDart, DTDC',
        },
        {
          key: 'tracking',
          label: 'Tracking Number / AWB',
          type: 'text',
          required: true,
          placeholder: 'Enter courier tracking ID',
        },
      ],
    });
    if (!res) return;
    this.api.shipOrder(orderId, res['carrier'], res['tracking']).subscribe({
      next: () => {
        this.feedback.set('Online order marked SHIPPED.');
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to ship order.'),
    });
  }

  markDelivered(orderId: string): void {
    this.api.updateOrderStatus(orderId, 'DELIVERED', 'Delivered to customer').subscribe({
      next: () => {
        this.feedback.set('Online order marked DELIVERED.');
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to update status.'),
    });
  }
}
