import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { PaginationBarComponent } from '../../shared/components/pagination-bar.component';
import { PivexaModalService } from '../../shared/components/pivexa-modal.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';
import { resolveProductThumb } from '../../shared/utils/media.util';
import { printHtmlDirectly } from '../../shared/utils/print.util';
import { openWhatsAppBill } from '../../shared/utils/whatsapp.util';

@Component({
  selector: 'pvx-ta-orders',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, FormsModule, MatCardModule, MatButtonModule, StatusPillComponent, PaginationBarComponent],
  template: `
    <div class="head">
      <div>
        <h1>Orders, Fulfilment &amp; Refunds</h1>
        <p>Filter Online Website orders vs. Offline In-Store POS bills, print invoices/packing slips, dispatch shipments, and process refunds.</p>
      </div>
      <div class="tabs">
        <input
          type="search"
          class="search-inp"
          [(ngModel)]="searchTerm"
          (keyup.enter)="onSearch()"
          placeholder="Search order # or customer..."
        />
        <button type="button" [class.active]="filter() === 'ALL'" (click)="setChannel('ALL')">All</button>
        <button type="button" [class.active]="filter() === 'ONLINE'" (click)="setChannel('ONLINE')">🌐 Online</button>
        <button type="button" [class.active]="filter() === 'OFFLINE'" (click)="setChannel('OFFLINE')">🏪 Store</button>
      </div>
    </div>
    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }
    <mat-card class="panel">
      @if (orders().length === 0) {
        <p class="empty">No orders found for this channel yet.</p>
      } @else {
        <table class="tbl">
          <thead>
            <tr>
              <th>Order / Bill #</th>
              <th>Channel (Online / Store)</th>
              <th>Items</th>
              <th>Customer</th>
              <th>Total</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (o of orders(); track o.id) {
              <tr>
                <td><code>{{ o.orderNumber }}</code></td>
                <td>
                  <span class="ch-badge" [class.ch-pos]="isOfflinePos(o)" [class.ch-online]="!isOfflinePos(o)">
                    {{ isOfflinePos(o) ? '🏪 Store' : '🌐 Online' }}
                  </span>
                </td>
                <td>
                  <div class="item-thumbs">
                    @for (it of (o.items || []).slice(0, 2); track it.id) {
                      @if (thumb(it.product); as src) {
                        <img [src]="src" [alt]="it.productNameSnapshot" class="mini-thumb" />
                      }
                    }
                    <span>{{ o._count?.items || o.items?.length || 1 }}</span>
                  </div>
                </td>
                <td>{{ o.customer?.fullName || '-' }}</td>
                <td><strong>{{ o.totalAmount | currency: o.currency : 'symbol' : '1.0-2' }}</strong></td>
                <td><pvx-ta-status-pill [label]="o.orderStatus" [variant]="o.orderStatus === 'DELIVERED' ? 'ok' : (o.orderStatus === 'CANCELLED' ? 'error' : 'warn')" /></td>
                <td><pvx-ta-status-pill [label]="o.paymentStatus" [variant]="o.paymentStatus === 'PAID' ? 'ok' : 'neutral'" /></td>
                <td>{{ o.createdAt | date: 'short' }}</td>
                <td class="actions">
                  <button mat-stroked-button color="primary" (click)="printOrderDocument(o.id, 'INVOICE')">Invoice</button>
                  <button mat-stroked-button class="wa-btn" (click)="shareOnWhatsApp(o.id)">WhatsApp</button>
                  @if (!isOfflinePos(o)) {
                    <button mat-stroked-button (click)="printOrderDocument(o.id, 'PACKING_SLIP')">Packing Slip</button>
                  }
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
        <pvx-ta-pagination
          label="orders"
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
      .tabs { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
      .search-inp { border: 1px solid #cbd5e1; border-radius: 9px; padding: 7px 12px; font-size: 13px; min-width: 210px; font-family: inherit; }
      .tabs button { border: 1px solid #cbd5e1; background: #fff; border-radius: 9px; padding: 7px 13px; font-size: 12.5px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .tabs button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
      .ch-badge { font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; white-space: nowrap; }
      .ch-online { background: #eef2ff; color: #4338ca; }
      .ch-pos { background: #ecfdf5; color: #047857; }
      .banner { padding: 10px 14px; border-radius: 8px; margin-bottom: 12px; font-size: 13px; }
      .banner.ok { background: #dcfce7; color: #166534; }
      .banner.err { background: #fee2e2; color: #991b1b; }
      .panel { padding: 20px; }
      .actions { display: flex; gap: 6px; flex-wrap: wrap; }
      .wa-btn { color: #15803d !important; border-color: #86efac !important; }
      .item-thumbs { display: flex; align-items: center; gap: 5px; }
      .mini-thumb { width: 30px; height: 36px; object-fit: cover; border-radius: 6px; border: 1px solid #e2e8f0; }
      .empty { color: #64748b; font-size: 13px; }
    `,
  ],
})
export class OrdersPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly modal = inject(PivexaModalService);
  readonly orders = signal<any[]>([]);
  readonly storeSettings = signal<any | null>(null);
  readonly page = signal(1);
  readonly limit = signal(15);
  readonly total = signal(0);
  readonly totalPages = signal(1);
  readonly filter = signal<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  searchTerm = '';
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  thumb(p: any): string | null {
    return resolveProductThumb(p);
  }

  isOfflinePos(o: any): boolean {
    return String(o?.orderNumber || '').startsWith('POS-');
  }

  ngOnInit(): void {
    this.load();
    this.api.getStoreSettings().subscribe({
      next: (s) => this.storeSettings.set(s),
      error: () => {},
    });
  }

  load(): void {
    const ch = this.filter();
    this.api
      .listOrders({
        channel: ch === 'ALL' ? undefined : ch,
        search: this.searchTerm.trim() || undefined,
        page: this.page(),
        limit: this.limit(),
      })
      .subscribe({
        next: (r) => {
          this.orders.set(r.items);
          this.total.set(r.total);
          this.totalPages.set(r.totalPages);
        },
        error: (err) => this.error.set(err?.error?.error?.message || 'Failed to load orders.'),
      });
  }

  setChannel(ch: 'ALL' | 'ONLINE' | 'OFFLINE'): void {
    this.filter.set(ch);
    this.page.set(1);
    this.load();
  }

  onSearch(): void {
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

  printOrderDocument(orderId: string, kind: 'INVOICE' | 'PACKING_SLIP'): void {
    this.error.set(null);
    this.api.getOrderDetail(orderId).subscribe({
      next: (order) => {
        const html = this.buildOrderPrintHtml(order, kind);
        printHtmlDirectly(html);
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to load order details for printing.'),
    });
  }

  shareOnWhatsApp(orderId: string): void {
    this.error.set(null);
    this.api.getOrderDetail(orderId).subscribe({
      next: (order) => {
        openWhatsAppBill({
          storeName: this.storeSettings()?.storeName || 'PIVEXA Store',
          orderNumber: order.orderNumber,
          channel: this.isOfflinePos(order) ? 'IN-STORE POS' : 'ONLINE',
          customerName: order.customer?.fullName || order.shippingAddressJson?.recipientName,
          customerPhone: order.customer?.phone || order.shippingAddressJson?.phone,
          currency: order.currency || this.storeSettings()?.currency || 'INR',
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
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to load order details for WhatsApp.'),
    });
  }

  async ship(orderId: string): Promise<void> {
    const res = await this.modal.open({
      eyebrow: 'ORDER FULFILMENT',
      title: 'Dispatch Shipment',
      subtitle: 'Enter courier carrier and tracking number to mark this order as SHIPPED and notify the customer.',
      tone: 'info',
      confirmText: 'Mark as Shipped',
      fields: [
        {
          key: 'carrier',
          label: 'Courier / Carrier Name',
          type: 'text',
          required: true,
          defaultValue: 'Delhivery',
          placeholder: 'e.g. Delhivery, BlueDart, DTDC, India Post',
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

  async refund(order: any): Promise<void> {
    const maxAmt = Number(order.totalAmount || 0);
    const res = await this.modal.open({
      eyebrow: 'REFUND PROCESSING',
      title: `Process Refund (${order.orderNumber})`,
      subtitle: `Issue a full or partial refund up to ${order.currency || 'INR'} ${maxAmt}. Recorded permanently in audit logs.`,
      tone: 'danger',
      confirmText: 'Process Refund',
      fields: [
        {
          key: 'amount',
          label: `Refund Amount (Max ${maxAmt})`,
          type: 'number',
          required: true,
          min: 1,
          max: maxAmt,
          defaultValue: maxAmt,
        },
        {
          key: 'reason',
          label: 'Refund Reason',
          type: 'textarea',
          required: true,
          minLength: 5,
          defaultValue: 'Customer return',
          placeholder: 'Reason for refunding this order',
        },
      ],
    });
    if (!res) return;
    const amount = Number(res['amount']);
    if (!amount) return;
    this.api.createRefund(order.id, amount, res['reason']).subscribe({
      next: () => {
        this.feedback.set('Refund processed.');
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Refund failed.'),
    });
  }

  private buildOrderPrintHtml(order: any, kind: 'INVOICE' | 'PACKING_SLIP'): string {
    const store = this.storeSettings();
    const storeName = this.esc(store?.storeName || 'PIVEXA Store');
    const storePhone = this.esc(store?.supportPhone || '');
    const storeEmail = this.esc(store?.supportEmail || '');
    const brandColor = /^#[0-9a-fA-F]{3,8}$/.test(store?.primaryColor || '') ? store.primaryColor : '#0f172a';
    const currency = (order?.currency || store?.currency || 'INR').toUpperCase();
    const sym = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : `${currency} `;
    const money = (v: unknown) => `${sym}${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const isSlip = kind === 'PACKING_SLIP';
    const docTitle = isSlip ? 'PACKING SLIP / DISPATCH LABEL' : 'TAX INVOICE';
    const orderDate = order?.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : '';
    const addr = order?.shippingAddressJson || {};
    const addressLines = [
      addr.recipientName || order?.customer?.fullName,
      addr.phone || order?.customer?.phone,
      addr.line1,
      addr.line2,
      [addr.city, addr.state, addr.postalCode].filter(Boolean).join(', '),
      addr.country,
    ]
      .filter(Boolean)
      .map((l) => `<div>${this.esc(String(l))}</div>`)
      .join('');

    const items = Array.isArray(order?.items) ? order.items : [];
    const totalQty = items.reduce((s: number, it: any) => s + Number(it.quantity || 0), 0);

    const rowsHtml = items
      .map((it: any, idx: number) => {
        const variantLabel = [it.variant?.size ? `Size: ${it.variant.size}` : '', it.variant?.colour ? `Color: ${it.variant.colour}` : '']
          .filter(Boolean)
          .join(' · ');
        return `<tr>
          <td>${idx + 1}</td>
          <td>
            <strong>${this.esc(it.productNameSnapshot || it.product?.name || 'Item')}</strong>
            ${variantLabel ? `<div class="sub">${this.esc(variantLabel)}</div>` : ''}
          </td>
          <td><code>${this.esc(it.skuSnapshot || it.variant?.sku || it.product?.sku || '-')}</code></td>
          <td class="num">${it.quantity}</td>
          ${
            isSlip
              ? `<td class="num">&#9744; Packed</td>`
              : `<td class="num">${money(it.unitPrice)}</td>
                 <td class="num"><strong>${money(it.lineTotal ?? Number(it.unitPrice || 0) * Number(it.quantity || 0))}</strong></td>`
          }
        </tr>`;
      })
      .join('');

    const payment = order?.payments?.[0];
    const trackingHtml = order?.trackingNumber
      ? `<div><strong>Courier:</strong> ${this.esc(order.shippingCarrier || '-')} · <strong>AWB / Tracking:</strong> <code>${this.esc(order.trackingNumber)}</code></div>`
      : '';

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${docTitle} — ${this.esc(order?.orderNumber || '')}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; font-size: 12.5px; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid ${brandColor}; padding-bottom: 12px; margin-bottom: 16px; }
    .brand { font-size: 20px; font-weight: 800; color: ${brandColor}; letter-spacing: 0.02em; }
    .doc-badge { background: ${brandColor}; color: #fff; font-weight: 800; font-size: 12px; padding: 6px 12px; border-radius: 6px; letter-spacing: 0.06em; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; }
    .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .box h4 { margin: 0 0 6px; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th { background: #f1f5f9; text-align: left; padding: 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1.5px solid #cbd5e1; }
    td { padding: 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    .num { text-align: right; white-space: nowrap; }
    .sub { font-size: 11px; color: #475569; margin-top: 2px; }
    .totals { width: 280px; margin-left: auto; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
    .tot-row { display: flex; justify-content: space-between; padding: 3px 0; }
    .tot-row.grand { border-top: 1.5px solid #0f172a; margin-top: 6px; padding-top: 8px; font-size: 15px; font-weight: 800; }
    .footer { margin-top: 28px; border-top: 1px solid #e2e8f0; padding-top: 10px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <header class="header">
    <div>
      <div class="brand">${storeName}</div>
      <div>${[storePhone ? `Phone: ${storePhone}` : '', storeEmail].filter(Boolean).join(' · ')}</div>
    </div>
    <div style="text-align:right">
      <div class="doc-badge">${docTitle}</div>
      <div style="margin-top:6px"><strong>Order #:</strong> <code>${this.esc(order?.orderNumber || '')}</code></div>
      <div><strong>Date:</strong> ${this.esc(orderDate)}</div>
    </div>
  </header>

  <section class="meta-grid">
    <div class="box">
      <h4>${isSlip ? 'Ship To / Recipient' : 'Billed & Shipped To'}</h4>
      ${addressLines || `<div>${this.esc(order?.customer?.fullName || 'Walk-in Customer')}</div>`}
      ${order?.customer?.email ? `<div class="sub">${this.esc(order.customer.email)}</div>` : ''}
    </div>
    <div class="box">
      <h4>Order &amp; Fulfilment Details</h4>
      <div><strong>Channel:</strong> ${this.isOfflinePos(order) ? 'In-Store POS' : 'Online Storefront'}</div>
      <div><strong>Order Status:</strong> ${this.esc(order?.orderStatus || '-')}</div>
      <div><strong>Payment:</strong> ${this.esc(order?.paymentStatus || '-')}${payment?.provider ? ` (${this.esc(payment.provider)})` : ''}</div>
      <div><strong>Total Units:</strong> ${totalQty}</div>
      ${trackingHtml}
    </div>
  </section>

  <table>
    <thead>
      <tr>
        <th style="width:36px">#</th>
        <th>Product &amp; Variant</th>
        <th>SKU</th>
        <th class="num">Qty</th>
        ${isSlip ? '<th class="num">Check</th>' : '<th class="num">Unit Price</th><th class="num">Amount</th>'}
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  ${
    isSlip
      ? `<div class="box"><strong>Warehouse / Courier Note:</strong> Verify SKU and quantity for all ${totalQty} unit(s) before sealing parcel. No prices are shown on this packing slip.</div>`
      : `<div class="totals">
          <div class="tot-row"><span>Subtotal</span><span>${money(order?.subtotalAmount)}</span></div>
          ${Number(order?.discountAmount || 0) > 0 ? `<div class="tot-row"><span>Discount</span><span>- ${money(order.discountAmount)}</span></div>` : ''}
          ${Number(order?.taxAmount || 0) > 0 ? `<div class="tot-row"><span>Tax / GST</span><span>${money(order.taxAmount)}</span></div>` : ''}
          ${Number(order?.shippingAmount || 0) > 0 ? `<div class="tot-row"><span>Shipping</span><span>${money(order.shippingAmount)}</span></div>` : ''}
          <div class="tot-row grand"><span>Grand Total</span><span>${money(order?.totalAmount)}</span></div>
        </div>`
  }

  <footer class="footer">
    <span>Thank you for shopping with ${storeName}!</span>
    <span>Computer-generated ${isSlip ? 'packing slip' : 'tax invoice'} · No signature required</span>
  </footer>
</body>
</html>`;
  }

  private esc(input: string): string {
    return input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
