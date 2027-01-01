import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Subscription } from 'rxjs';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { TenantAuthService } from '../../core/services/tenant-auth.service';
import { PosOfflineQueueService, QueuedOfflinePosBill } from '../../core/services/pos-offline-queue.service';
import { TenantRealtimeService } from '../../core/services/tenant-realtime.service';
import { PaginationBarComponent } from '../../shared/components/pagination-bar.component';
import { StatusPillComponent } from '../../shared/components/status-pill.component';
import { colourHex, resolveProductThumb } from '../../shared/utils/media.util';
import { openWhatsAppBill } from '../../shared/utils/whatsapp.util';

interface BillLine {
  productId: string;
  variantId?: string;
  name: string;
  sku: string;
  colour?: string;
  size?: string;
  thumbUrl?: string | null;
  catalogPrice: number;
  purchasePrice: number;
  unitPrice: number;
  taxRate: number;
  quantity: number;
  maxStock: number;
}

@Component({
  selector: 'pvx-ta-pos-billing',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, FormsModule, MatProgressSpinnerModule, StatusPillComponent, PaginationBarComponent],
  template: `
    <div class="pos-head no-print">
      <div>
        <div class="title-row">
          <span class="eyebrow">OMNICHANNEL POS & STORE BILLING</span>
          <button type="button" class="live-pill" [class.offline-pill]="!offlineQueue.isOnline()" [class.paused]="offlineQueue.isOnline() && !realtime.connected()" (click)="toggleLiveSync()">
            <span class="pulse-dot"></span>
            @if (!offlineQueue.isOnline()) {
              OFFLINE MODE — BILLS QUEUED LOCALLY
            } @else if (!liveSync()) {
              PUSH SYNC PAUSED
            } @else if (realtime.connected()) {
              ONLINE · REAL-TIME PUSH (0 POLLING)
            } @else {
              CONNECTING LIVE STREAM...
            }
          </button>
        </div>
        <h1>Store Billing & Live Online Order Sync</h1>
        <p>Ring up walk-in customers and receive real-time online orders from your storefront automatically.</p>
      </div>
      <div class="head-stats">
        <div class="stat-pill">
          <span>Online Orders</span>
          <strong>{{ onlineCount() }}</strong>
        </div>
        <div class="stat-pill">
          <span>Counter Bills</span>
          <strong>{{ posCount() }}</strong>
        </div>
      </div>
    </div>

    @if (syncNotice()) {
      <div class="sync-toast no-print">
        <span>{{ syncNotice() }}</span>
        <button type="button" (click)="syncNotice.set(null)">Dismiss</button>
      </div>
    }

    @if (offlineQueue.pendingBills().length > 0) {
      <section class="queue-panel no-print">
        <div class="queue-head">
          <div>
            <strong>Offline Counter Bills Waiting to Sync ({{ offlineQueue.pendingBills().length }})</strong>
            <span>Stored safely on this device — auto-syncs to PostgreSQL &amp; Online Storefront as soon as internet connects.</span>
          </div>
          <button
            type="button"
            class="btn-dark"
            [disabled]="!offlineQueue.isOnline() || offlineQueue.syncing()"
            (click)="syncQueuedBills()"
          >
            {{ offlineQueue.syncing() ? 'Syncing...' : (offlineQueue.isOnline() ? 'Sync Now (' + offlineQueue.pendingBills().length + ')' : 'Waiting for Internet...') }}
          </button>
        </div>
        <div class="queue-list">
          @for (qb of offlineQueue.pendingBills(); track qb.idempotencyKey) {
            <div class="queue-row" [class.conflict]="qb.status === 'CONFLICT'">
              <div>
                <code>{{ qb.localBillNumber }}</code>
                <strong>{{ qb.receiptPreview.customer.fullName }}</strong> ·
                {{ qb.receiptPreview.order.totalAmount | currency: qb.receiptPreview.order.currency : 'symbol' : '1.0-2' }}
                @if (qb.errorMessage) {
                  <div class="conflict-msg">⚠ {{ qb.errorMessage }}</div>
                }
              </div>
              <div class="queue-actions">
                <button type="button" class="print-row-btn" (click)="receipt.set(qb.receiptPreview)">Print Bill</button>
                <button type="button" class="clear-btn" (click)="discardQueued(qb)">Discard</button>
              </div>
            </div>
          }
        </div>
      </section>
    }

    @if (receipt(); as r) {
      <section class="receipt-wrap">
        <div class="receipt-card" id="printable-bill">
          <div class="rcpt-top">
            <div>
              <span class="rcpt-tag">{{ r.channel === 'ONLINE' ? 'ONLINE ORDER TAX INVOICE' : 'IN-STORE COUNTER BILL' }}</span>
              <h2>{{ r.store?.storeName || storeName() }}</h2>
              @if (r.store?.address) { <p class="rcpt-meta">{{ r.store.address }}</p> }
              @if (r.store?.phone) { <p class="rcpt-meta">Phone: {{ r.store.phone }}</p> }
            </div>
            <div class="rcpt-right">
              <strong class="bill-no">{{ r.order.orderNumber }}</strong>
              <span>{{ r.order.createdAt | date: 'medium' }}</span>
              <span class="paid-chip">{{ r.order.paymentStatus }} · {{ r.channel }}</span>
            </div>
          </div>

          <div class="rcpt-customer">
            <div><strong>Customer:</strong> {{ r.customer?.fullName || 'Walk-in Customer' }}</div>
            @if (r.customer?.phone) { <div><strong>Phone:</strong> {{ r.customer.phone }}</div> }
            @if (r.customer?.email) { <div><strong>Email:</strong> {{ r.customer.email }}</div> }
            @if (r.payment?.providerPaymentId) { <div><strong>Ref:</strong> <code>{{ r.payment.providerPaymentId }}</code></div> }
          </div>

          <table class="rcpt-table">
            <thead>
              <tr><th>Item</th><th>SKU</th><th>Qty</th><th>Rate</th><th>Tax</th><th>Amount</th></tr>
            </thead>
            <tbody>
              @for (item of r.items; track $index) {
                <tr>
                  <td><strong>{{ item.productNameSnapshot }}</strong></td>
                  <td><code>{{ item.skuSnapshot }}</code></td>
                  <td>{{ item.quantity }}</td>
                  <td>{{ item.unitPrice | currency: r.order.currency : 'symbol' : '1.0-2' }}</td>
                  <td>{{ item.taxAmount | currency: r.order.currency : 'symbol' : '1.0-2' }}</td>
                  <td><strong>{{ item.totalAmount | currency: r.order.currency : 'symbol' : '1.0-2' }}</strong></td>
                </tr>
              }
            </tbody>
          </table>

          <div class="rcpt-totals">
            <div><span>Subtotal</span><span>{{ r.order.subtotal | currency: r.order.currency : 'symbol' : '1.0-2' }}</span></div>
            @if (+r.order.discountAmount > 0) {
              <div class="disc"><span>Discount</span><span>-{{ r.order.discountAmount | currency: r.order.currency : 'symbol' : '1.0-2' }}</span></div>
            }
            <div><span>Tax (GST)</span><span>{{ r.order.taxAmount | currency: r.order.currency : 'symbol' : '1.0-2' }}</span></div>
            <div class="grand"><span>Total</span><strong>{{ r.order.totalAmount | currency: r.order.currency : 'symbol' : '1.0-2' }}</strong></div>
          </div>

          <p class="rcpt-foot">Thank you for shopping with {{ r.store?.storeName || storeName() }}!</p>
        </div>

        <div class="rcpt-actions no-print">
          <button type="button" class="btn-print" (click)="printBill()">Print / Save PDF Bill</button>
          <button type="button" class="btn-wa" (click)="shareReceiptOnWhatsApp(r)">💬 Send Bill on WhatsApp</button>
          <button type="button" class="btn-new" (click)="receipt.set(null)">Close Invoice</button>
        </div>
      </section>
    }

    <div class="pos-grid no-print">
      <!-- LEFT: Product & SKU Selector -->
      <section class="card-panel">
        <div class="search-row">
          <input
            type="search"
            class="search-input"
            [(ngModel)]="searchTerm"
            (ngModelChange)="onCatalogSearchInput()"
            (keyup.enter)="quickAddBySku()"
            placeholder="Search product or scan SKU / barcode / PIVEXA QR & press Enter..."
          />
          <button type="button" class="btn-dark" (click)="quickAddBySku()">Quick Add</button>
          <button type="button" class="btn-scan" (click)="toggleScanner()">
            {{ scannerOpen() ? 'Close Scanner' : '📷 Scan QR / Barcode' }}
          </button>
        </div>

        @if (scannerOpen()) {
          <div class="scanner-box">
            <div class="scanner-top">
              <div>
                <strong>Live QR &amp; Barcode POS Scanner</strong>
                <span class="sub-sm">Scan a PIVEXA product QR sticker with your camera, or scan/paste via USB barcode gun.</span>
              </div>
              <button type="button" class="clear-btn" (click)="closeScanner()">Close</button>
            </div>

            <div class="scanner-input-row">
              <input
                type="text"
                class="search-input"
                [(ngModel)]="scanManualValue"
                (keyup.enter)="processScannedCode(scanManualValue)"
                placeholder="Scan with USB gun or paste PIVEXA QR URL / token / barcode..."
              />
              <button type="button" class="btn-dark" [disabled]="scanBusy()" (click)="processScannedCode(scanManualValue)">
                {{ scanBusy() ? 'Looking up...' : 'Add Scanned Item' }}
              </button>
            </div>

            <div class="cam-controls">
              @if (!cameraActive()) {
                <button type="button" class="btn-scan-cam" (click)="startCameraScanner()">Start Camera Scanner</button>
              } @else {
                <button type="button" class="clear-btn" (click)="stopCameraScanner()">Stop Camera</button>
              }
              @if (scanFeedback()) {
                <span class="scan-msg">{{ scanFeedback() }}</span>
              }
            </div>

            <video #scannerVideo class="scanner-video" [class.hidden]="!cameraActive()" autoplay playsinline muted></video>
          </div>
        }

        @if (loading()) {
          <div class="state-box"><mat-spinner diameter="24" /><span>Loading store catalog & stock...</span></div>
        } @else if (filteredProducts().length === 0) {
          <div class="state-box">No active products match "{{ searchTerm }}".</div>
        } @else {
          <div class="prod-grid">
            @for (p of filteredProducts(); track p.id) {
              <article class="prod-card" [class.oos]="remainingStockFor(p.id) <= 0">
                <div class="prod-media-row">
                  @if (thumb(p); as src) {
                    <img [src]="src" [alt]="p.name" class="pos-thumb" />
                  } @else {
                    <span class="pos-thumb-ph">{{ (p.name || 'P').slice(0, 1).toUpperCase() }}</span>
                  }
                  <div class="prod-head-meta">
                    <div class="prod-top">
                      <span class="sku-tag">{{ p.sku }}</span>
                      <span class="stock-chip" [class.low]="remainingStockFor(p.id) <= 5" [class.out]="remainingStockFor(p.id) <= 0">
                        @if (stockFor(p.id) <= 0) {
                          Out of stock
                        } @else if (inBillQty(p.id) > 0) {
                          {{ remainingStockFor(p.id) }} left ({{ inBillQty(p.id) }} in bill)
                        } @else {
                          {{ remainingStockFor(p.id) }} left
                        }
                      </span>
                    </div>
                    <h3>{{ p.name }}</h3>
                    <div class="price-line">
                      <strong>{{ (p.discountPrice ?? p.sellingPrice) | currency: currency() : 'symbol' : '1.0-0' }}</strong>
                      @if (p.discountPrice && p.discountPrice < p.sellingPrice) {
                        <span class="mrp">{{ p.sellingPrice | currency: currency() : 'symbol' : '1.0-0' }}</span>
                      }
                    </div>
                  </div>
                </div>

                @if (p.variants && p.variants.length > 0) {
                  <div class="variant-row">
                    @for (v of p.variants; track v.id) {
                      <button type="button" class="var-btn" [disabled]="remainingStockFor(p.id, v.id) <= 0" (click)="addToBill(p, v)">
                        @if (v.colour) { <span class="swatch-dot" [style.background]="swatch(v.colour)"></span> }
                        {{ v.colour ? v.colour + ' ' : '' }}{{ v.size || v.sku }} ({{ remainingStockFor(p.id, v.id) }})
                      </button>
                    }
                  </div>
                } @else {
                  <button type="button" class="add-btn" [disabled]="remainingStockFor(p.id) <= 0" (click)="addToBill(p)">
                    @if (stockFor(p.id) <= 0) {
                      Out of Stock
                    } @else if (remainingStockFor(p.id) <= 0) {
                      All {{ inBillQty(p.id) }} Added to Bill
                    } @else if (inBillQty(p.id) > 0) {
                      + Add More ({{ inBillQty(p.id) }} in bill)
                    } @else {
                      + Add to Bill
                    }
                  </button>
                }
              </article>
            }
          </div>
          <pvx-ta-pagination
            label="products"
            [pageSizes]="[12, 24, 48]"
            [page]="prodPage()"
            [limit]="prodLimit()"
            [total]="prodTotal()"
            [totalPages]="prodTotalPages()"
            (pageChange)="onProdPageChange($event)"
            (limitChange)="onProdLimitChange($event)"
          />
        }
      </section>

      <!-- RIGHT: Active Counter Bill -->
      <aside class="card-panel bill-pane">
        <div class="bill-head">
          <h2>New Counter Bill</h2>
          @if (billLines().length > 0) {
            <button type="button" class="clear-btn" (click)="clearBill()">Clear</button>
          }
        </div>

        <div class="cust-fields">
          <input type="text" [(ngModel)]="customerName" placeholder="Customer Name (Walk-in)" />
          <input type="tel" [(ngModel)]="customerPhone" placeholder="Mobile (optional)" />
        </div>

        @if (billLines().length === 0) {
          <div class="bill-empty">
            <strong>Counter bill is empty</strong>
            <p>Tap a product on the left or scan a SKU to add items.</p>
          </div>
        } @else {
          <div class="bill-items">
            @for (line of billLines(); track line.productId + (line.variantId || '')) {
              <div class="bill-line">
                @if (line.thumbUrl) {
                  <img [src]="line.thumbUrl" [alt]="line.name" class="bill-thumb" />
                }
                <div class="line-info">
                  <strong>{{ line.name }}</strong>
                  <div class="neg-price-row">
                    <span>
                      @if (line.colour) { <span class="swatch-dot" [style.background]="swatch(line.colour)"></span> }
                      Cost {{ line.purchasePrice | currency: currency() : 'symbol' : '1.0-0' }} · Sold ₹
                    </span>
                    <input
                      type="number"
                      min="0"
                      class="price-edit"
                      [value]="line.unitPrice"
                      (input)="updateLinePrice(line, $event)"
                      title="Edit negotiated price for this customer (e.g. 680 or 650)"
                    />
                  </div>
                </div>
                <div class="qty-ctrl">
                  <button type="button" (click)="updateQty(line, -1)">−</button>
                  <span>{{ line.quantity }}</span>
                  <button type="button" (click)="updateQty(line, 1)">+</button>
                </div>
                <strong class="line-total">{{ (line.unitPrice * line.quantity) | currency: currency() : 'symbol' : '1.0-0' }}</strong>
              </div>
            }
          </div>
        }

        <div class="discount-row">
          <label>Counter Discount ({{ currency() }})</label>
          <input
            type="number"
            min="0"
            [ngModel]="discountAmount()"
            (ngModelChange)="onDiscountChange($event)"
            placeholder="0"
          />
        </div>

        <div>
          <span class="pay-label">PAYMENT MODE</span>
          <div class="pay-modes">
            <button type="button" [class.active]="paymentMethod === 'CASH'" (click)="paymentMethod = 'CASH'">Cash</button>
            <button type="button" [class.active]="paymentMethod === 'UPI'" (click)="paymentMethod = 'UPI'">UPI / QR</button>
            <button type="button" [class.active]="paymentMethod === 'CARD'" (click)="paymentMethod = 'CARD'">Card</button>
          </div>
          @if (paymentMethod !== 'CASH') {
            <input type="text" class="ref-input" [(ngModel)]="paymentReference" placeholder="UPI Txn ID / Card Ref (optional)" />
          }
        </div>

        <div class="summary-box">
          <div><span>Subtotal</span><span>{{ subtotal() | currency: currency() : 'symbol' : '1.0-2' }}</span></div>
          @if (appliedDiscount() > 0) {
            <div class="disc"><span>Extra Discount</span><span>-{{ appliedDiscount() | currency: currency() : 'symbol' : '1.0-2' }}</span></div>
          }
          <div><span>Est. Tax (GST)</span><span>{{ estimatedTax() | currency: currency() : 'symbol' : '1.0-2' }}</span></div>
          <div class="grand-row"><span>Grand Total</span><strong>{{ grandTotal() | currency: currency() : 'symbol' : '1.0-2' }}</strong></div>
        </div>

        @if (billLines().length > 0) {
          <div class="profit-meter" [class.loss]="billProfit() < 0">
            <span>
              <strong>Cashier Only:</strong>
              Wholesale Cost {{ billWholesaleCost() | currency: currency() : 'symbol' : '1.0-0' }}
            </span>
            <strong>
              @if (billProfit() < 0) {
                ⚠ Loss {{ billProfit() | currency: currency() : 'symbol' : '1.0-0' }}
              } @else {
                Profit +{{ billProfit() | currency: currency() : 'symbol' : '1.0-0' }} ({{ billMarginPct() }}%)
              }
            </strong>
          </div>
        }

        @if (error()) { <div class="err-box">{{ error() }}</div> }

        <button type="button" class="checkout-btn" [disabled]="submitting() || billLines().length === 0" (click)="completeSale()">
          @if (submitting()) {
            Generating Bill...
          } @else if (!offlineQueue.isOnline()) {
            Complete Offline Sale &amp; Print Bill →
          } @else {
            Complete Sale &amp; Generate Bill →
          }
        </button>
      </aside>
    </div>

    <!-- UNIFIED OMNICHANNEL LIVE BILLS LEDGER (ONLINE + COUNTER POS) -->
    <section class="card-panel no-print">
      <div class="recent-head">
        <div>
          <h2>Unified Live Bills (Online Store + Counter POS)</h2>
          <span class="muted">Zero-polling real-time push stream: online orders and stock changes arrive in &lt;50ms.</span>
        </div>
        <div class="filter-tabs">
          <button type="button" [class.active]="channelFilter() === 'ALL'" (click)="setChannelFilter('ALL')">
            All
          </button>
          <button type="button" [class.active]="channelFilter() === 'ONLINE'" (click)="setChannelFilter('ONLINE')">
            Online
          </button>
          <button type="button" [class.active]="channelFilter() === 'POS'" (click)="setChannelFilter('POS')">
            Counter POS
          </button>
          <button type="button" class="sync-now-btn" (click)="syncOrders(true)">Sync Now</button>
        </div>
      </div>

      @if (visibleOrders().length === 0) {
        <p class="muted">No bills found in this view yet.</p>
      } @else {
        <table class="tbl">
          <thead>
            <tr>
              <th>Bill / Order #</th>
              <th>Channel</th>
              <th>Customer</th>
              <th>Items</th>
              <th>Total</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Date</th>
              <th>Bill</th>
            </tr>
          </thead>
          <tbody>
            @for (o of visibleOrders(); track o.id) {
              <tr>
                <td>
                  <code class="bill-code" [class.online]="!isPos(o)">{{ o.orderNumber }}</code>
                </td>
                <td>
                  <span class="ch-badge" [class.ch-pos]="isPos(o)" [class.ch-online]="!isPos(o)">
                    {{ isPos(o) ? '🏪 Store' : '🌐 Online' }}
                  </span>
                </td>
                <td>
                  <strong>{{ o.customer?.fullName || 'Walk-in Customer' }}</strong>
                  @if (o.customer?.phone) { <div class="sub-sm">{{ o.customer.phone }}</div> }
                </td>
                <td>
                  <div class="order-items-preview">
                    @for (it of (o.items || []).slice(0, 2); track it.id) {
                      @if (thumb(it.product); as src) {
                        <img [src]="src" [alt]="it.productNameSnapshot" class="mini-thumb" />
                      }
                    }
                    <span>{{ o._count?.items || o.items?.length || 1 }} item(s)</span>
                  </div>
                </td>
                <td><strong>{{ o.totalAmount | currency: o.currency : 'symbol' : '1.0-2' }}</strong></td>
                <td><pvx-ta-status-pill [label]="o.orderStatus" [variant]="o.orderStatus === 'DELIVERED' ? 'ok' : 'warn'" /></td>
                <td><pvx-ta-status-pill [label]="o.paymentStatus" [variant]="o.paymentStatus === 'PAID' ? 'ok' : 'neutral'" /></td>
                <td class="sub-sm">{{ o.createdAt | date: 'short' }}</td>
                <td>
                  <div class="bill-row-actions">
                    <button type="button" class="print-row-btn" (click)="openBillForOrder(o.id)">Print Bill</button>
                    <button type="button" class="wa-row-btn" title="Send Bill on WhatsApp" (click)="shareOrderRowOnWhatsApp(o.id)">WhatsApp</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <pvx-ta-pagination
          label="bills & orders"
          [pageSizes]="[10, 20, 50]"
          [page]="ordersPage()"
          [limit]="ordersLimit()"
          [total]="ordersTotal()"
          [totalPages]="ordersTotalPages()"
          (pageChange)="onOrdersPageChange($event)"
          (limitChange)="onOrdersLimitChange($event)"
        />
      }
    </section>
  `,
  styles: [
    `
      .pos-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 18px; flex-wrap: wrap; }
      .title-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: #059669; }
      .live-pill { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #a7f3d0; background: #ecfdf5; color: #047857; font-size: 10.5px; font-weight: 800; padding: 3px 10px; border-radius: 999px; cursor: pointer; font-family: inherit; }
      .live-pill.paused { background: #f1f5f9; border-color: #cbd5e1; color: #64748b; }
      .live-pill.offline-pill { background: #fffbeb; border-color: #fcd34d; color: #b45309; }
      .live-pill.offline-pill .pulse-dot { background: #f59e0b; }
      .queue-panel { background: #fffbeb; border: 1.5px solid #fcd34d; border-radius: 16px; padding: 16px 20px; margin-bottom: 18px; }
      .queue-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
      .queue-head strong { display: block; font-size: 14.5px; color: #78350f; }
      .queue-head span { font-size: 12px; color: #92400e; }
      .queue-list { display: flex; flex-direction: column; gap: 8px; }
      .queue-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; background: #fff; border: 1px solid #fde68a; border-radius: 10px; padding: 9px 12px; font-size: 13px; }
      .queue-row.conflict { border-color: #fca5a5; background: #fef2f2; }
      .conflict-msg { font-size: 12px; color: #991b1b; font-weight: 600; margin-top: 2px; }
      .queue-actions { display: flex; gap: 10px; align-items: center; }
      .pulse-dot { width: 7px; height: 7px; border-radius: 50%; background: #10b981; }
      .live-pill.paused .pulse-dot { background: #94a3b8; }
      .pos-head h1 { margin: 4px 0; font-size: 25px; font-weight: 800; }
      .pos-head p, .muted { margin: 0; font-size: 13.5px; color: #64748b; }
      .head-stats { display: flex; gap: 10px; }
      .stat-pill { background: #fff; border: 1px solid var(--pvx-border); border-radius: 12px; padding: 10px 16px; text-align: right; }
      .stat-pill span { display: block; font-size: 11px; color: #64748b; font-weight: 600; }
      .stat-pill strong { font-size: 19px; font-weight: 800; }
      .sync-toast { display: flex; justify-content: space-between; align-items: center; background: #ecfdf5; border: 1px solid #6ee7b7; color: #065f46; padding: 11px 16px; border-radius: 12px; margin-bottom: 16px; font-size: 13.5px; font-weight: 600; }
      .sync-toast button { background: none; border: none; color: #047857; font-weight: 800; cursor: pointer; }
      .pos-grid { display: grid; grid-template-columns: 1.45fr 1fr; gap: 20px; align-items: start; margin-bottom: 22px; }
      .card-panel { background: #fff; border: 1px solid var(--pvx-border); border-radius: 18px; padding: 20px; box-shadow: 0 2px 12px rgba(15, 23, 42, 0.04); }
      .search-row { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; }
      .search-input { flex: 1; min-width: 200px; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 14px; font-size: 14px; font-family: inherit; }
      .btn-dark { background: #0f172a; color: #fff; border: none; border-radius: 10px; padding: 0 18px; min-height: 40px; font-size: 13px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .btn-scan { background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; border-radius: 10px; padding: 0 14px; min-height: 40px; font-size: 13px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .btn-scan:hover { background: #e0e7ff; }
      .scanner-box { background: #f8fafc; border: 1.5px solid #c7d2fe; border-radius: 14px; padding: 14px; margin-bottom: 16px; display: flex; flex-direction: column; gap: 10px; }
      .scanner-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
      .scanner-top strong { display: block; font-size: 14px; color: #0f172a; }
      .scanner-input-row { display: flex; gap: 8px; flex-wrap: wrap; }
      .cam-controls { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
      .btn-scan-cam { background: #059669; color: #fff; border: none; border-radius: 8px; padding: 7px 14px; font-size: 12.5px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .scan-msg { font-size: 12.5px; font-weight: 600; color: #1e40af; }
      .scanner-video { width: 100%; max-height: 240px; object-fit: cover; border-radius: 10px; background: #0f172a; }
      .scanner-video.hidden { display: none; }
      .state-box { padding: 32px; text-align: center; color: #64748b; display: flex; align-items: center; justify-content: center; gap: 10px; }
      .prod-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(205px, 1fr)); gap: 12px; }
      .prod-card { border: 1px solid var(--pvx-border); border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 8px; background: #fafafa; }
      .prod-card:hover:not(.oos) { border-color: #059669; background: #fff; }
      .prod-card.oos { opacity: 0.55; }
      .prod-top { display: flex; justify-content: space-between; align-items: center; }
      .sku-tag { font-size: 11px; font-weight: 700; background: #e2e8f0; color: #334155; padding: 2px 7px; border-radius: 6px; }
      .stock-chip { font-size: 11px; font-weight: 700; color: #047857; background: #ecfdf5; padding: 2px 8px; border-radius: 999px; }
      .stock-chip.low { color: #b45309; background: #fef3c7; }
      .stock-chip.out { color: #991b1b; background: #fee2e2; }
      .prod-card h3 { margin: 0; font-size: 14.5px; font-weight: 700; }
      .price-line { display: flex; gap: 8px; align-items: baseline; }
      .price-line strong { font-size: 17px; font-weight: 800; }
      .mrp { font-size: 12px; color: #94a3b8; text-decoration: line-through; }
      .add-btn { margin-top: auto; width: 100%; background: #0f172a; color: #fff; border: none; border-radius: 9px; padding: 9px; font-size: 12.5px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .add-btn:hover:not(:disabled) { background: #059669; }
      .add-btn:disabled { background: #cbd5e1; cursor: not-allowed; }
      .variant-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: auto; }
      .var-btn { display: inline-flex; align-items: center; gap: 4px; border: 1px solid #0f172a; background: #fff; color: #0f172a; border-radius: 8px; padding: 4px 8px; font-size: 11px; font-weight: 700; cursor: pointer; }
      .prod-media-row { display: flex; gap: 10px; align-items: flex-start; }
      .pos-thumb { width: 52px; height: 64px; object-fit: cover; border-radius: 10px; border: 1px solid #e2e8f0; flex-shrink: 0; }
      .pos-thumb-ph { width: 52px; height: 64px; border-radius: 10px; background: #f1f5f9; color: #64748b; font-weight: 800; display: grid; place-items: center; flex-shrink: 0; }
      .prod-head-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
      .bill-thumb { width: 34px; height: 42px; object-fit: cover; border-radius: 6px; border: 1px solid #e2e8f0; flex-shrink: 0; }
      .mini-thumb { width: 28px; height: 34px; object-fit: cover; border-radius: 5px; border: 1px solid #e2e8f0; }
      .order-items-preview { display: flex; align-items: center; gap: 5px; font-size: 12px; }
      .swatch-dot { width: 10px; height: 10px; border-radius: 50%; border: 1px solid rgba(15, 23, 42, 0.25); display: inline-block; flex-shrink: 0; }
      .neg-price-row { display: flex; align-items: center; gap: 5px; font-size: 11px; color: #64748b; margin-top: 2px; }
      .price-edit { width: 68px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 2px 6px; font-size: 12px; font-weight: 700; color: #0f172a; }
      .profit-meter { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 9px 12px; border-radius: 10px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-size: 12px; }
      .profit-meter.loss { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
      .bill-pane { position: sticky; top: 84px; display: flex; flex-direction: column; gap: 13px; }
      .bill-head { display: flex; justify-content: space-between; align-items: center; }
      .bill-head h2 { margin: 0; font-size: 18px; font-weight: 800; }
      .clear-btn { background: none; border: none; color: #dc2626; font-size: 12.5px; font-weight: 700; cursor: pointer; }
      .cust-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .cust-fields input, .discount-row input, .ref-input { width: 100%; border: 1px solid #cbd5e1; border-radius: 10px; padding: 9px 11px; font-size: 13px; font-family: inherit; }
      .bill-empty { text-align: center; padding: 24px 12px; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px; color: #64748b; }
      .bill-empty strong { display: block; color: #0f172a; margin-bottom: 3px; }
      .bill-empty p { margin: 0; font-size: 12.5px; }
      .bill-items { display: flex; flex-direction: column; gap: 8px; max-height: 260px; overflow-y: auto; }
      .bill-line { display: flex; align-items: center; gap: 8px; padding: 9px; border-radius: 10px; background: #f8fafc; border: 1px solid #e2e8f0; }
      .line-info { flex: 1; min-width: 0; }
      .line-info strong { display: block; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .line-info span { font-size: 11.5px; color: #64748b; }
      .qty-ctrl { display: flex; align-items: center; gap: 5px; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 2px 4px; }
      .qty-ctrl button { border: none; background: transparent; width: 22px; height: 22px; font-weight: 800; cursor: pointer; }
      .line-total { font-size: 13.5px; min-width: 54px; text-align: right; }
      .discount-row { display: flex; justify-content: space-between; align-items: center; font-size: 13px; font-weight: 600; }
      .discount-row input { width: 110px; text-align: right; }
      .pay-label { display: block; font-size: 10.5px; font-weight: 800; letter-spacing: 0.1em; color: #64748b; margin-bottom: 7px; }
      .pay-modes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 8px; }
      .pay-modes button { padding: 9px; border-radius: 10px; border: 1px solid #cbd5e1; background: #fff; font-weight: 700; font-size: 13px; cursor: pointer; font-family: inherit; }
      .pay-modes button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
      .summary-box { background: #f8fafc; border-radius: 12px; padding: 13px; display: flex; flex-direction: column; gap: 6px; font-size: 13.5px; }
      .summary-box > div { display: flex; justify-content: space-between; }
      .disc { color: #059669; font-weight: 600; }
      .grand-row { border-top: 1px solid #cbd5e1; padding-top: 8px; margin-top: 3px; font-size: 16px; font-weight: 800; }
      .err-box { padding: 10px 12px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 13px; }
      .checkout-btn { width: 100%; height: 46px; border: none; border-radius: 12px; background: linear-gradient(135deg, #10b981, #059669); color: #fff; font-size: 14px; font-weight: 800; cursor: pointer; font-family: inherit; }
      .checkout-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .receipt-wrap { margin-bottom: 22px; }
      .receipt-card { background: #fff; border: 2px solid #0f172a; border-radius: 16px; padding: 26px; max-width: 780px; margin: 0 auto 12px; }
      .rcpt-top { display: flex; justify-content: space-between; gap: 16px; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 14px; }
      .rcpt-tag { font-size: 10.5px; font-weight: 800; letter-spacing: 0.14em; color: #059669; }
      .rcpt-top h2 { margin: 4px 0; font-size: 21px; font-weight: 800; }
      .rcpt-meta { margin: 2px 0; font-size: 12.5px; color: #475569; }
      .rcpt-right { text-align: right; display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: #475569; }
      .bill-no { font-size: 16px; color: #0f172a; }
      .paid-chip { display: inline-block; background: #ecfdf5; color: #047857; font-weight: 800; font-size: 11px; padding: 3px 10px; border-radius: 999px; align-self: flex-end; }
      .rcpt-customer { display: flex; flex-wrap: wrap; gap: 16px; font-size: 13px; margin-bottom: 14px; background: #f8fafc; padding: 10px 14px; border-radius: 10px; }
      .rcpt-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 14px; }
      .rcpt-table th, .rcpt-table td { text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0; }
      .rcpt-totals { max-width: 260px; margin-left: auto; display: flex; flex-direction: column; gap: 5px; font-size: 13.5px; }
      .rcpt-totals > div { display: flex; justify-content: space-between; }
      .rcpt-totals .grand { border-top: 2px solid #0f172a; padding-top: 7px; margin-top: 4px; font-size: 16px; }
      .rcpt-foot { text-align: center; font-size: 12.5px; color: #64748b; margin: 16px 0 0; }
      .rcpt-actions { display: flex; justify-content: center; gap: 12px; flex-wrap: wrap; }
      .btn-print { background: #0f172a; color: #fff; border: none; padding: 10px 20px; border-radius: 10px; font-weight: 700; cursor: pointer; }
      .btn-wa { background: #16a34a; color: #fff; border: none; padding: 10px 20px; border-radius: 10px; font-weight: 700; cursor: pointer; }
      .btn-wa:hover { background: #15803d; }
      .btn-new { background: #fff; color: #0f172a; border: 1px solid #cbd5e1; padding: 10px 20px; border-radius: 10px; font-weight: 700; cursor: pointer; }
      .bill-row-actions { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
      .wa-row-btn { background: #ecfdf5; color: #15803d; border: 1px solid #86efac; border-radius: 8px; padding: 6px 10px; font-size: 12px; font-weight: 700; cursor: pointer; }
      .wa-row-btn:hover { background: #dcfce7; }
      .recent-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; }
      .recent-head h2 { margin: 0 0 2px; font-size: 17px; font-weight: 700; }
      .filter-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
      .filter-tabs button { border: 1px solid #cbd5e1; background: #fff; border-radius: 9px; padding: 6px 12px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .filter-tabs button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
      .sync-now-btn { border-color: #10b981 !important; color: #047857 !important; }
      .bill-code { background: #ecfdf5; color: #047857; padding: 3px 8px; border-radius: 6px; font-weight: 700; font-size: 12px; }
      .bill-code.online { background: #eef2ff; color: #4338ca; }
      .ch-badge { font-size: 10.5px; font-weight: 800; padding: 3px 8px; border-radius: 999px; }
      .ch-pos { background: #ecfdf5; color: #047857; }
      .ch-online { background: #eef2ff; color: #4338ca; }
      .sub-sm { font-size: 12px; color: #64748b; }
      .print-row-btn { background: #0f172a; color: #fff; border: none; border-radius: 8px; padding: 6px 11px; font-size: 12px; font-weight: 700; cursor: pointer; }
      @media (max-width: 1020px) { .pos-grid { grid-template-columns: 1fr; } .bill-pane { position: static; } }
      @media print { .no-print { display: none !important; } .receipt-card { border: none; padding: 0; max-width: 100%; } }
    `,
  ],
})
export class PosBillingPageComponent implements OnInit, OnDestroy {
  private readonly api = inject(TenantAdminApiService);
  private readonly auth = inject(TenantAuthService);
  readonly offlineQueue = inject(PosOfflineQueueService);
  readonly realtime = inject(TenantRealtimeService);
  private streamSub?: Subscription;
  private knownOrderIds = new Set<string>();
  private initializedOrders = false;

  @ViewChild('scannerVideo') scannerVideoRef?: ElementRef<HTMLVideoElement>;
  private cameraStream?: MediaStream;
  private scanLoopTimer?: ReturnType<typeof setInterval>;
  private lastScannedRaw = '';
  private lastScannedAt = 0;

  readonly scannerOpen = signal(false);
  readonly cameraActive = signal(false);
  readonly scanBusy = signal(false);
  readonly scanFeedback = signal<string | null>(null);
  scanManualValue = '';

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly liveSync = signal(true);
  readonly syncNotice = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly products = signal<any[]>([]);
  readonly prodPage = signal(1);
  readonly prodLimit = signal(12);
  readonly prodTotal = signal(0);
  readonly prodTotalPages = signal(1);
  readonly inventory = signal<any[]>([]);
  readonly allOrders = signal<any[]>([]);
  readonly ordersPage = signal(1);
  readonly ordersLimit = signal(10);
  readonly ordersTotal = signal(0);
  readonly ordersTotalPages = signal(1);
  readonly channelFilter = signal<'ALL' | 'ONLINE' | 'POS'>('ALL');
  readonly storeName = signal('PIVEXA Store');
  readonly storePhone = signal('');
  readonly currency = signal('INR');
  readonly taxEnabled = signal(true);
  readonly defaultTaxRate = signal(0);
  readonly billLines = signal<BillLine[]>([]);
  readonly receipt = signal<any | null>(null);
  readonly discountAmount = signal(0);

  searchTerm = '';
  customerName = '';
  customerPhone = '';
  paymentMethod: 'CASH' | 'UPI' | 'CARD' = 'CASH';
  paymentReference = '';

  readonly onlineCount = computed(() => this.allOrders().filter((o) => !this.isPos(o)).length);
  readonly posCount = computed(() => this.allOrders().filter((o) => this.isPos(o)).length);
  readonly visibleOrders = computed(() => {
    const mode = this.channelFilter();
    if (mode === 'ONLINE') return this.allOrders().filter((o) => !this.isPos(o));
    if (mode === 'POS') return this.allOrders().filter((o) => this.isPos(o));
    return this.allOrders();
  });

  readonly filteredProducts = computed(() => {
    const q = this.searchTerm.trim().toLowerCase();
    const list = this.products().filter((p) => p.status === 'ACTIVE');
    if (!q) return list;
    return list.filter(
      (p) =>
        p.name?.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.barcode?.toLowerCase().includes(q),
    );
  });

  readonly subtotal = computed(() =>
    Number(this.billLines().reduce((sum, l) => sum + l.unitPrice * l.quantity, 0).toFixed(2)),
  );
  readonly appliedDiscount = computed(() =>
    Number(Math.min(this.subtotal(), Math.max(0, Number(this.discountAmount()) || 0)).toFixed(2)),
  );
  readonly estimatedTax = computed(() => {
    if (!this.taxEnabled()) return 0;
    const sub = this.subtotal();
    if (sub <= 0) return 0;
    const discRatio = this.appliedDiscount() / sub;
    const rawTax = this.billLines().reduce((sum, l) => {
      const lineSub = l.unitPrice * l.quantity;
      const taxableLine = Math.max(0, lineSub * (1 - discRatio));
      return sum + Number(((taxableLine * l.taxRate) / 100).toFixed(2));
    }, 0);
    return Number(rawTax.toFixed(2));
  });
  readonly grandTotal = computed(() =>
    Number(Math.max(0, this.subtotal() - this.appliedDiscount() + this.estimatedTax()).toFixed(2)),
  );
  readonly billWholesaleCost = computed(() =>
    Number(this.billLines().reduce((sum, l) => sum + l.purchasePrice * l.quantity, 0).toFixed(2)),
  );
  readonly billProfit = computed(() =>
    Number((Math.max(0, this.subtotal() - this.appliedDiscount()) - this.billWholesaleCost()).toFixed(2)),
  );
  readonly billMarginPct = computed(() => {
    const net = Math.max(0, this.subtotal() - this.appliedDiscount());
    return net > 0 ? Math.round((this.billProfit() / net) * 100) : 0;
  });

  onDiscountChange(val: number | string | null): void {
    const parsed = Number(val);
    this.discountAmount.set(Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
  }

  ngOnInit(): void {
    const tenantId = this.auth.user()?.activeTenantId || this.auth.user()?.memberships?.[0]?.tenantId || 'default';
    this.offlineQueue.initForTenant(tenantId, () => {
      this.realtime.connect();
      void this.syncQueuedBills();
    });

    // Hydrate from local device cache immediately so POS works even with zero internet
    const cached = this.offlineQueue.loadSnapshot();
    if (cached) {
      this.storeName.set(cached.storeName);
      this.storePhone.set(cached.storePhone);
      this.currency.set(cached.currency);
      this.defaultTaxRate.set(cached.defaultTaxRate);
      this.products.set(cached.products);
      this.inventory.set(cached.inventory);
      this.loading.set(false);
    }

    if (this.offlineQueue.isOnline()) {
      this.loadData();
      this.realtime.connect();
      if (this.offlineQueue.pendingBills().length > 0) {
        void this.syncQueuedBills();
      }
    } else {
      this.loading.set(false);
    }

    this.streamSub = this.realtime.events$.subscribe((evt) => {
      if (evt.type === 'CONNECTED') return;
      this.syncOrders(false);
      this.api.listInventory().subscribe({
        next: (inv) => {
          this.inventory.set(inv || []);
          this.persistLocalSnapshot();
        },
        error: () => {},
      });
      if (evt.type === 'ORDER_CREATED' && evt.orderNumber) {
        this.syncNotice.set(`⚡ Live Online Order Synced: ${evt.orderNumber}`);
      }
    });
  }

  ngOnDestroy(): void {
    this.stopCameraScanner();
    this.streamSub?.unsubscribe();
    this.realtime.disconnect();
  }

  thumb(p: any): string | null {
    return resolveProductThumb(p);
  }
  swatch(c?: string): string {
    return colourHex(c);
  }

  isPos(order: any): boolean {
    return String(order?.orderNumber || '').startsWith('POS-');
  }

  toggleLiveSync(): void {
    const next = !this.liveSync();
    this.liveSync.set(next);
    if (next) {
      this.realtime.connect();
      this.syncOrders(false);
    } else {
      this.realtime.disconnect();
    }
  }

  loadProductsPage(): void {
    if (!this.offlineQueue.isOnline()) {
      this.loading.set(false);
      return;
    }
    this.api.listProducts(this.searchTerm.trim(), this.prodPage(), this.prodLimit()).subscribe({
      next: (r) => {
        this.products.set(r.items || []);
        this.prodTotal.set(r.total);
        this.prodTotalPages.set(r.totalPages);
        this.loading.set(false);
        this.persistLocalSnapshot();
      },
      error: () => this.loading.set(false),
    });
  }

  onCatalogSearchInput(): void {
    this.prodPage.set(1);
    this.loadProductsPage();
  }

  onProdPageChange(p: number): void {
    this.prodPage.set(p);
    this.loadProductsPage();
  }

  onProdLimitChange(l: number): void {
    this.prodLimit.set(l);
    this.prodPage.set(1);
    this.loadProductsPage();
  }

  setChannelFilter(ch: 'ALL' | 'ONLINE' | 'POS'): void {
    this.channelFilter.set(ch);
    this.ordersPage.set(1);
    this.syncOrders(false);
  }

  onOrdersPageChange(p: number): void {
    this.ordersPage.set(p);
    this.syncOrders(false);
  }

  onOrdersLimitChange(l: number): void {
    this.ordersLimit.set(l);
    this.ordersPage.set(1);
    this.syncOrders(false);
  }

  loadData(): void {
    this.loading.set(true);
    this.api.getStoreSettings().subscribe({
      next: (s) => {
        if (s?.storeName) this.storeName.set(s.storeName);
        if (s?.supportPhone) this.storePhone.set(s.supportPhone);
        if (s?.currency) this.currency.set(s.currency);
        if (s?.taxEnabled != null) this.taxEnabled.set(Boolean(s.taxEnabled));
        if (s?.defaultTaxRate != null) this.defaultTaxRate.set(Number(s.defaultTaxRate));
      },
      error: () => {},
    });
    this.loadProductsPage();
    this.api.listInventory().subscribe({
      next: (inv) => {
        this.inventory.set(inv || []);
        this.persistLocalSnapshot();
      },
      error: () => {},
    });
    this.syncOrders(false);
  }

  private persistLocalSnapshot(): void {
    if (this.products().length === 0) return;
    this.offlineQueue.saveSnapshot({
      savedAt: new Date().toISOString(),
      storeName: this.storeName(),
      storePhone: this.storePhone(),
      currency: this.currency(),
      defaultTaxRate: this.defaultTaxRate(),
      products: this.products(),
      inventory: this.inventory(),
    });
  }

  syncOrders(manual: boolean): void {
    const ch = this.channelFilter();
    this.api
      .listOrders({
        channel: ch === 'ONLINE' ? 'ONLINE' : ch === 'POS' ? 'OFFLINE' : undefined,
        page: this.ordersPage(),
        limit: this.ordersLimit(),
      })
      .subscribe({
        next: (r) => {
          const items = r.items || [];
          this.ordersTotal.set(r.total);
          this.ordersTotalPages.set(r.totalPages);
        if (this.initializedOrders) {
          const freshOnline = items.filter((o: any) => !this.knownOrderIds.has(o.id) && !this.isPos(o));
          if (freshOnline.length > 0) {
            this.syncNotice.set(
              `New online order synced: ${freshOnline[0].orderNumber} (${freshOnline[0].customer?.fullName || 'Customer'})`,
            );
          } else if (manual) {
            this.syncNotice.set('POS ledger & inventory are up to date.');
          }
        }
        items.forEach((o: any) => this.knownOrderIds.add(o.id));
        this.initializedOrders = true;
        this.allOrders.set(items);
      },
      error: () => {},
    });
  }

  openBillForOrder(orderId: string): void {
    this.api.getOrderDetail(orderId).subscribe({
      next: (order) => {
        this.receipt.set({
          order,
          customer: order.customer,
          items: order.items || [],
          payment: order.payments?.[0] || null,
          channel: this.isPos(order) ? 'IN-STORE POS' : 'ONLINE',
          store: { storeName: this.storeName(), phone: this.storePhone() },
        });
        if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
      },
      error: () => this.error.set('Unable to load bill details for this order.'),
    });
  }

  stockFor(productId: string, variantId?: string): number {
    const row = this.inventory().find(
      (b) => b.productId === productId && (variantId ? b.variantId === variantId : !b.variantId),
    );
    if (!row) {
      return this.inventory()
        .filter((b) => b.productId === productId)
        .reduce((s, r) => s + Math.max(0, (r.onHandQty || 0) - (r.reservedQty || 0)), 0);
    }
    return Math.max(0, (row.onHandQty || 0) - (row.reservedQty || 0));
  }

  inBillQty(productId: string, variantId?: string): number {
    return this.billLines()
      .filter((l) => l.productId === productId && (variantId ? l.variantId === variantId : true))
      .reduce((sum, l) => sum + l.quantity, 0);
  }

  remainingStockFor(productId: string, variantId?: string): number {
    return Math.max(
      0,
      this.stockFor(productId, variantId) -
        this.inBillQty(productId, variantId) -
        this.offlineQueue.queuedQtyFor(productId, variantId),
    );
  }

  quickAddBySku(): void {
    const q = this.searchTerm.trim();
    if (!q) return;
    if (this.extractQrToken(q)) {
      this.processScannedCode(q);
      this.searchTerm = '';
      return;
    }
    const lower = q.toLowerCase();
    const exact = this.products().find((p) => p.sku?.toLowerCase() === lower || p.barcode?.toLowerCase() === lower);
    const candidate = exact || this.filteredProducts()[0];
    if (candidate && (!candidate.variants || candidate.variants.length === 0)) {
      this.addToBill(candidate);
      this.searchTerm = '';
    }
  }

  toggleScanner(): void {
    if (this.scannerOpen()) {
      this.closeScanner();
    } else {
      this.scannerOpen.set(true);
      this.scanFeedback.set('Ready — start camera or scan with USB barcode/QR gun.');
    }
  }

  closeScanner(): void {
    this.stopCameraScanner();
    this.scannerOpen.set(false);
    this.scanFeedback.set(null);
  }

  async startCameraScanner(): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.scanFeedback.set('Camera not available in this browser. Use a USB scanner or paste code above.');
      return;
    }
    try {
      this.cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      this.cameraActive.set(true);
      setTimeout(() => {
        const video = this.scannerVideoRef?.nativeElement;
        if (video && this.cameraStream) {
          video.srcObject = this.cameraStream;
          void video.play();
        }
      }, 40);

      const BarcodeDetectorCtor = (window as any).BarcodeDetector;
      if (!BarcodeDetectorCtor) {
        this.scanFeedback.set(
          'Camera active, but this browser lacks built-in BarcodeDetector. Use Chrome/Edge or paste/USB-scan above.',
        );
        return;
      }

      const detector = new BarcodeDetectorCtor({
        formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e'],
      });
      this.scanFeedback.set('Scanning live... point camera at any PIVEXA QR tag or product barcode.');
      this.scanLoopTimer = setInterval(async () => {
        const video = this.scannerVideoRef?.nativeElement;
        if (!video || video.readyState < 2 || this.scanBusy()) return;
        try {
          const hits = await detector.detect(video);
          if (hits && hits.length > 0 && hits[0].rawValue) {
            const raw = String(hits[0].rawValue).trim();
            const now = Date.now();
            if (raw === this.lastScannedRaw && now - this.lastScannedAt < 2500) return;
            this.lastScannedRaw = raw;
            this.lastScannedAt = now;
            this.processScannedCode(raw);
          }
        } catch {
          // ignore frame decode glitches
        }
      }, 350);
    } catch {
      this.cameraActive.set(false);
      this.scanFeedback.set('Camera permission denied or unavailable. You can still paste or USB-scan codes above.');
    }
  }

  stopCameraScanner(): void {
    if (this.scanLoopTimer) {
      clearInterval(this.scanLoopTimer);
      this.scanLoopTimer = undefined;
    }
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((t) => t.stop());
      this.cameraStream = undefined;
    }
    this.cameraActive.set(false);
  }

  private extractQrToken(raw: string): string | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('pvxqr_')) return trimmed.split(/[?#\s]/)[0];
    const match = trimmed.match(/\/qr\/(pvxqr_[a-zA-Z0-9_-]+)/);
    return match ? match[1] : null;
  }

  processScannedCode(rawInput: string): void {
    const code = (rawInput || '').trim();
    if (!code) return;

    const qrToken = this.extractQrToken(code);
    if (qrToken) {
      this.scanBusy.set(true);
      this.scanFeedback.set(`Resolving PIVEXA QR token ${qrToken}...`);
      this.api.resolveQrToken(qrToken).subscribe({
        next: (res) => {
          this.scanBusy.set(false);
          const prod = res?.product;
          const variant = res?.variant;
          if (!prod) {
            this.scanFeedback.set('QR code did not return a product.');
            return;
          }
          // Merge scanned product into local list if not currently on page 1
          const existing = this.products().find((p) => p.id === prod.id);
          const targetProd = existing || prod;
          this.addToBill(targetProd, variant || undefined);
          this.scanManualValue = '';
          this.scanFeedback.set(`✓ Added "${prod.name}"${variant ? ` (${variant.sku})` : ''} to counter bill!`);
          this.syncNotice.set(`📷 Scanned & added: ${prod.name}`);
        },
        error: (err) => {
          this.scanBusy.set(false);
          this.scanFeedback.set(err?.error?.error?.message || 'Invalid or unrecognized PIVEXA QR token.');
        },
      });
      return;
    }

    // Fallback: match local product or variant by SKU / Barcode
    const lower = code.toLowerCase();
    for (const p of this.products()) {
      if (p.sku?.toLowerCase() === lower || p.barcode?.toLowerCase() === lower) {
        this.addToBill(p);
        this.scanManualValue = '';
        this.scanFeedback.set(`✓ Added "${p.name}" (SKU ${p.sku}) to counter bill!`);
        return;
      }
      const vMatch = (p.variants || []).find(
        (v: any) => v.sku?.toLowerCase() === lower || v.barcode?.toLowerCase() === lower,
      );
      if (vMatch) {
        this.addToBill(p, vMatch);
        this.scanManualValue = '';
        this.scanFeedback.set(`✓ Added "${p.name}" (${vMatch.sku}) to counter bill!`);
        return;
      }
    }

    // Not on current page — query backend search
    this.scanBusy.set(true);
    this.api.listProducts(code, 1, 5).subscribe({
      next: (r) => {
        this.scanBusy.set(false);
        const match = (r.items || []).find(
          (p: any) =>
            p.sku?.toLowerCase() === lower ||
            p.barcode?.toLowerCase() === lower ||
            (p.variants || []).some((v: any) => v.sku?.toLowerCase() === lower || v.barcode?.toLowerCase() === lower),
        ) || r.items?.[0];
        if (!match) {
          this.scanFeedback.set(`No product found matching "${code}".`);
          return;
        }
        const vMatch = (match.variants || []).find(
          (v: any) => v.sku?.toLowerCase() === lower || v.barcode?.toLowerCase() === lower,
        );
        this.addToBill(match, vMatch || undefined);
        this.scanManualValue = '';
        this.scanFeedback.set(`✓ Added "${match.name}" to counter bill!`);
      },
      error: () => {
        this.scanBusy.set(false);
        this.scanFeedback.set(`Unable to look up "${code}".`);
      },
    });
  }

  addToBill(product: any, variant?: any): void {
    this.error.set(null);
    const maxStock = Math.max(
      0,
      this.stockFor(product.id, variant?.id) - this.offlineQueue.queuedQtyFor(product.id, variant?.id),
    );
    if (maxStock <= 0) {
      this.error.set(`${product.name} is currently out of stock.`);
      return;
    }
    const lines = [...this.billLines()];
    const idx = lines.findIndex(
      (l) => l.productId === product.id && (l.variantId || null) === (variant?.id || null),
    );
    if (idx >= 0) {
      if (lines[idx].quantity >= maxStock) {
        this.error.set(`Only ${maxStock} units available for ${lines[idx].name}.`);
        return;
      }
      lines[idx] = { ...lines[idx], quantity: lines[idx].quantity + 1 };
    } else {
      const label = variant
        ? `${product.name} (${[variant.colour, variant.size].filter(Boolean).join(' / ') || variant.sku})`
        : product.name;
      const catalogPrice = Number(variant?.discountPrice ?? variant?.sellingPrice ?? product.discountPrice ?? product.sellingPrice);
      const purchasePrice =
        Number(variant?.purchasePrice || 0) > 0
          ? Number(variant.purchasePrice)
          : Number(product.purchasePrice || 0);
      lines.push({
        productId: product.id,
        variantId: variant?.id,
        name: label,
        sku: variant?.sku || product.sku,
        colour: variant?.colour || undefined,
        size: variant?.size || undefined,
        thumbUrl: resolveProductThumb(product),
        catalogPrice,
        purchasePrice,
        unitPrice: catalogPrice,
        taxRate: Number(product.taxRate ?? this.defaultTaxRate()),
        quantity: 1,
        maxStock,
      });
    }
    this.billLines.set(lines);
  }

  updateLinePrice(line: BillLine, event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (!Number.isFinite(val) || val < 0) return;
    this.billLines.set(
      this.billLines().map((l) =>
        l.productId === line.productId && (l.variantId || null) === (line.variantId || null)
          ? { ...l, unitPrice: val }
          : l,
      ),
    );
  }

  updateQty(line: BillLine, delta: number): void {
    const nextQty = line.quantity + delta;
    if (nextQty <= 0) {
      this.billLines.set(
        this.billLines().filter(
          (l) => !(l.productId === line.productId && (l.variantId || null) === (line.variantId || null)),
        ),
      );
      return;
    }
    if (nextQty > line.maxStock) {
      this.error.set(`Maximum available stock is ${line.maxStock}.`);
      return;
    }
    this.billLines.set(
      this.billLines().map((l) =>
        l.productId === line.productId && (l.variantId || null) === (line.variantId || null)
          ? { ...l, quantity: nextQty }
          : l,
      ),
    );
  }

  clearBill(): void {
    this.billLines.set([]);
    this.discountAmount.set(0);
    this.paymentReference = '';
    this.error.set(null);
  }

  completeSale(): void {
    if (this.billLines().length === 0) return;
    this.error.set(null);

    if (!this.offlineQueue.isOnline()) {
      this.saveAsOfflineBill();
      return;
    }

    this.submitting.set(true);
    const idempotencyKey = `pos_live_${Date.now()}_${Math.floor(100000 + Math.random() * 900000)}`;
    this.api
      .createPosSale({
        items: this.billLines().map((l) => ({
          productId: l.productId,
          ...(l.variantId ? { variantId: l.variantId } : {}),
          quantity: l.quantity,
          unitPriceOverride: l.unitPrice,
        })),
        customerName: this.customerName.trim() || undefined,
        customerPhone: this.customerPhone.trim() || undefined,
        paymentMethod: this.paymentMethod,
        paymentReference: this.paymentReference.trim() || undefined,
        discountAmount: this.appliedDiscount(),
        idempotencyKey,
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.receipt.set({ ...res, channel: 'IN-STORE POS' });
          this.resetBillForm();
          this.loadData();
        },
        error: (err) => {
          this.submitting.set(false);
          // Automatic offline fallback if shop Wi-Fi drops mid-request
          if (!err?.status || err.status === 0 || err.status >= 502) {
            this.offlineQueue.isOnline.set(false);
            this.saveAsOfflineBill();
            return;
          }
          this.error.set(err?.error?.error?.message || 'Unable to complete counter sale.');
        },
      });
  }

  private saveAsOfflineBill(): void {
    const queued = this.offlineQueue.enqueueOfflineBill({
      lines: this.billLines(),
      customerName: this.customerName.trim() || undefined,
      customerPhone: this.customerPhone.trim() || undefined,
      paymentMethod: this.paymentMethod,
      paymentReference: this.paymentReference.trim() || undefined,
      discountAmount: this.appliedDiscount(),
      subtotal: this.subtotal(),
      taxAmount: this.estimatedTax(),
      totalAmount: this.grandTotal(),
      currency: this.currency(),
      storeName: this.storeName(),
      storePhone: this.storePhone(),
    });
    this.receipt.set(queued.receiptPreview);
    this.syncNotice.set(
      `Offline Mode: ${queued.localBillNumber} saved locally & ready to print. It will auto-sync when internet reconnects!`,
    );
    this.resetBillForm();
  }

  private resetBillForm(): void {
    this.billLines.set([]);
    this.customerName = '';
    this.customerPhone = '';
    this.discountAmount.set(0);
    this.paymentReference = '';
  }

  async syncQueuedBills(): Promise<void> {
    const res = await this.offlineQueue.syncAll((payload) => this.api.createPosSale(payload));
    if (res.synced > 0) {
      this.syncNotice.set(
        `✓ Auto-synced ${res.synced} offline counter bill(s) to PostgreSQL & Online Storefront!`,
      );
      this.loadData();
    } else if (res.conflicts > 0) {
      this.error.set(
        `${res.conflicts} offline bill(s) hit a stock conflict during sync. Review below to restock & retry.`,
      );
    }
  }

  discardQueued(bill: QueuedOfflinePosBill): void {
    this.offlineQueue.discardBill(bill.idempotencyKey);
  }

  printBill(): void {
    if (typeof window !== 'undefined') window.print();
  }

  shareReceiptOnWhatsApp(r: any): void {
    openWhatsAppBill({
      storeName: r.store?.storeName || this.storeName(),
      orderNumber: r.order?.orderNumber || '',
      channel: r.channel,
      customerName: r.customer?.fullName,
      customerPhone: r.customer?.phone,
      currency: r.order?.currency || this.currency(),
      createdAt: r.order?.createdAt,
      orderStatus: r.order?.orderStatus,
      paymentStatus: r.order?.paymentStatus,
      subtotal: r.order?.subtotal ?? r.order?.subtotalAmount,
      discountAmount: r.order?.discountAmount,
      taxAmount: r.order?.taxAmount,
      totalAmount: r.order?.totalAmount,
      items: r.items || [],
    });
  }

  shareOrderRowOnWhatsApp(orderId: string): void {
    this.api.getOrderDetail(orderId).subscribe({
      next: (order) => {
        openWhatsAppBill({
          storeName: this.storeName(),
          orderNumber: order.orderNumber,
          channel: this.isPos(order) ? 'IN-STORE POS' : 'ONLINE',
          customerName: order.customer?.fullName,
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
      },
      error: () => this.error.set('Could not load order details for WhatsApp share.'),
    });
  }
}
