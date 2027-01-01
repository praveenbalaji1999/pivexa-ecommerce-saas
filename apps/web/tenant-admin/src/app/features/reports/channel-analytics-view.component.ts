import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, Input, OnChanges, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { PaginationBarComponent } from '../../shared/components/pagination-bar.component';
import { resolveAssetUrl } from '../../shared/utils/media.util';

@Component({
  selector: 'pvx-ta-channel-analytics',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    PaginationBarComponent,
  ],
  template: `
    <section class="hero" [class.hero-store]="channel === 'STORE'" [class.hero-online]="channel === 'ONLINE'">
      <div>
        <span class="eyebrow">
          {{ channel === 'STORE' ? 'OFFLINE SHOP COUNTER ANALYTICS & PROFIT' : 'ONLINE WEBSITE & MOBILE APP ANALYTICS & PROFIT' }}
        </span>
        <h1>
          {{ channel === 'STORE' ? '🏪 Store Counter Sales, GST & Raw Profit' : '🌐 Online Store Sales, GST & Raw Profit' }}
        </h1>
        <p>
          {{
            channel === 'STORE'
              ? '100% isolated counter POS numbers — exact manual discounts (₹20 / ₹30 cuts), separate GST, wholesale cost, raw profit & clean per-product margin %.'
              : '100% isolated online website & app numbers — coupons, separate GST, wholesale cost, raw profit & clean per-product margin %.'
          }}
        </p>
      </div>
      <div class="hero-actions">
        <a
          [routerLink]="channel === 'STORE' ? '/reports/online' : '/reports/store'"
          class="switch-btn"
        >
          {{ channel === 'STORE' ? 'Switch to 🌐 Online Reports →' : 'Switch to 🏪 Store Reports →' }}
        </a>
        <button type="button" class="export-btn" (click)="exportCsv()">
          Export {{ channel === 'STORE' ? 'Store' : 'Online' }} CSV ↓
        </button>
      </div>
    </section>

    <mat-card class="panel">
      <div class="filter-bar">
        <div class="presets">
          <button type="button" [class.active]="preset() === 'ALL'" (click)="applyPreset('ALL')">All Time</button>
          <button type="button" [class.active]="preset() === 'TODAY'" (click)="applyPreset('TODAY')">Today</button>
          <button type="button" [class.active]="preset() === '7D'" (click)="applyPreset('7D')">Last 7 Days</button>
          <button type="button" [class.active]="preset() === '30D'" (click)="applyPreset('30D')">Last 30 Days</button>
        </div>
        <div class="date-inputs">
          <mat-form-field appearance="outline" class="dt-field">
            <mat-label>From Date</mat-label>
            <input matInput type="date" [(ngModel)]="fromDate" />
          </mat-form-field>
          <mat-form-field appearance="outline" class="dt-field">
            <mat-label>To Date</mat-label>
            <input matInput type="date" [(ngModel)]="toDate" />
          </mat-form-field>
          <button mat-flat-button color="primary" type="button" (click)="applyCustomDates()">Apply</button>
        </div>
      </div>

      @if (loading()) {
        <div class="state-row"><mat-spinner diameter="24" /><span>Calculating clean profit, discounts &amp; GST...</span></div>
      } @else if (report(); as r) {
        <!-- 8 CLEAN SEPARATE FINANCIAL CARDS -->
        <div class="kpi-grid">
          <article class="kpi">
            <span class="kpi-lbl">{{ channel === 'STORE' ? 'Store Bills' : 'Online Orders' }}</span>
            <strong>{{ r.activeOrderCount ?? r.orderCount }}</strong>
            <small>{{ r.totalUnitsSold ?? 0 }} units sold @if (r.cancelledOrdersCount) { · {{ r.cancelledOrdersCount }} cancelled }</small>
          </article>

          <article class="kpi kpi-net">
            <span class="kpi-lbl">Net Sales (Excl. GST)</span>
            <strong>{{ (r.netSalesExclTax ?? 0) | currency: 'INR' : 'symbol' : '1.0-2' }}</strong>
            <small>Actual revenue after all discounts</small>
          </article>

          <article class="kpi kpi-gst">
            <span class="kpi-lbl">GST Collected (Separate)</span>
            <strong>{{ (r.totalGstCollected ?? 0) | currency: 'INR' : 'symbol' : '1.0-2' }}</strong>
            <small>Kept separate from profit</small>
          </article>

          <article class="kpi">
            <span class="kpi-lbl">Total Paid (Incl. GST)</span>
            <strong>{{ (r.grossSales ?? 0) | currency: 'INR' : 'symbol' : '1.0-2' }}</strong>
            <small>Net Sales + GST @if ((r.totalShippingCollected ?? 0) > 0) { + Shipping }</small>
          </article>

          <article class="kpi kpi-disc">
            <span class="kpi-lbl">Total Discounts Given</span>
            <strong>-{{ (r.totalDiscountsGiven ?? 0) | currency: 'INR' : 'symbol' : '1.0-2' }}</strong>
            <small>Manual cuts: ₹{{ r.totalManualDiscounts ?? 0 }} · Bill/Coupon: ₹{{ r.totalBillDiscounts ?? 0 }}</small>
          </article>

          <article class="kpi kpi-cost">
            <span class="kpi-lbl">Wholesale Cost (COGS)</span>
            <strong>{{ (r.totalWholesaleCost ?? 0) | currency: 'INR' : 'symbol' : '1.0-2' }}</strong>
            <small>Purchase cost of sold units</small>
          </article>

          <article class="kpi kpi-profit" [class.kpi-loss]="(r.totalProfit ?? 0) < 0">
            <span class="kpi-lbl">Raw Net Profit</span>
            <strong>
              {{ (r.totalProfit ?? 0) >= 0 ? '+' : '' }}{{ (r.totalProfit ?? 0) | currency: 'INR' : 'symbol' : '1.0-2' }}
            </strong>
            <small>Net Sales − Wholesale Cost (No GST)</small>
          </article>

          <article class="kpi kpi-margin" [class.kpi-loss]="(r.profitMarginPercent ?? 0) < 0">
            <span class="kpi-lbl">Clean Profit Margin %</span>
            <strong>{{ r.profitMarginPercent ?? 0 }}%</strong>
            <small>Raw Profit ÷ Net Sales × 100</small>
          </article>
        </div>

        <!-- PAYMENT MODE TALLY (Especially useful for Store Cash / UPI / Card) -->
        @if (paymentModes().length > 0) {
          <div class="pay-strip">
            <span class="pay-title">{{ channel === 'STORE' ? 'Counter Payment Collection:' : 'Online Payment Status:' }}</span>
            @for (pm of paymentModes(); track pm.mode) {
              <div class="pay-chip">
                <strong>{{ pm.label }}</strong>
                <span>{{ pm.count }} bills · {{ pm.totalInclGst | currency: 'INR' : 'symbol' : '1.0-2' }}</span>
              </div>
            }
          </div>
        }

        <!-- SECTION 1: PER-PRODUCT CLEAN MARGIN & RAW PROFIT BREAKDOWN -->
        <div class="sec-head">
          <div>
            <h2>Per-Product Clean Margin % &amp; Raw Profit ({{ productMargins().length }})</h2>
            <p class="sub">
              Exact per-product percentage margin after every ₹20 / ₹30 manual price cut or bill discount, with GST separated cleanly.
            </p>
          </div>
          <input
            type="search"
            class="search-inp"
            [(ngModel)]="prodSearch"
            (ngModelChange)="prodPage.set(1)"
            placeholder="Search product name or SKU..."
          />
        </div>

        @if (filteredProducts().length === 0) {
          <div class="empty-box">No {{ channel === 'STORE' ? 'store counter' : 'online website' }} product sales in this period.</div>
        } @else {
          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Wholesale Cost / Unit</th>
                  <th>Sold Price (After Disc.)</th>
                  <th>Discounts Given</th>
                  <th>Net Sales (Excl. GST)</th>
                  <th>GST (Separate)</th>
                  <th>Total Cost</th>
                  <th>Raw Profit</th>
                  <th>Clean Margin %</th>
                </tr>
              </thead>
              <tbody>
                @for (pm of pagedProducts(); track pm.productId) {
                  <tr>
                    <td>
                      <div class="prod-cell">
                        @if (thumbUrl(pm.thumbStorageKey); as src) {
                          <img [src]="src" [alt]="pm.productName" class="thumb" />
                        } @else {
                          <span class="thumb-ph">{{ (pm.productName || 'P').slice(0, 1).toUpperCase() }}</span>
                        }
                        <div>
                          <strong>{{ pm.productName }}</strong>
                          <div class="sub"><code>{{ pm.sku }}</code> · List {{ pm.listPrice | currency: 'INR' : 'symbol' : '1.0-0' }}</div>
                        </div>
                      </div>
                    </td>
                    <td><strong>{{ pm.unitsSold }}</strong></td>
                    <td>{{ pm.unitCost | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                    <td>
                      <strong>Avg {{ pm.avgSoldPrice | currency: 'INR' : 'symbol' : '1.0-2' }}</strong>
                      @if (pm.minSoldUnitPrice !== pm.maxSoldUnitPrice) {
                        <div class="sub">Range: ₹{{ pm.minSoldUnitPrice }} – ₹{{ pm.maxSoldUnitPrice }}</div>
                      }
                    </td>
                    <td>
                      @if (pm.discountGiven > 0) {
                        <span class="disc-txt">-{{ pm.discountGiven | currency: 'INR' : 'symbol' : '1.0-2' }}</span>
                        @if (pm.manualDiscountGiven > 0 && pm.billDiscountGiven > 0) {
                          <div class="sub">Manual ₹{{ pm.manualDiscountGiven }} + Bill ₹{{ pm.billDiscountGiven }}</div>
                        } @else if (pm.manualDiscountGiven > 0) {
                          <div class="sub">Manual price cut</div>
                        } @else {
                          <div class="sub">Bill / Coupon disc.</div>
                        }
                      } @else {
                        <span class="sub">₹0</span>
                      }
                    </td>
                    <td><strong>{{ pm.netRevenue | currency: 'INR' : 'symbol' : '1.0-2' }}</strong></td>
                    <td class="gst-cell">{{ pm.gstCollected | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                    <td>{{ pm.totalWholesaleCost | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                    <td>
                      <strong [class.p-ok]="pm.totalProfit >= 0" [class.p-loss]="pm.totalProfit < 0">
                        {{ pm.totalProfit >= 0 ? '+' : '' }}{{ pm.totalProfit | currency: 'INR' : 'symbol' : '1.0-2' }}
                      </strong>
                      <div class="sub">Avg {{ pm.avgProfitPerUnit >= 0 ? '+' : '' }}{{ pm.avgProfitPerUnit | currency: 'INR' : 'symbol' : '1.0-2' }}/unit</div>
                    </td>
                    <td>
                      <span
                        class="margin-pill"
                        [class.m-good]="pm.marginPercent >= 25"
                        [class.m-mid]="pm.marginPercent >= 0 && pm.marginPercent < 25"
                        [class.m-loss]="pm.marginPercent < 0"
                      >
                        {{ pm.marginPercent }}%
                      </span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <pvx-ta-pagination
            label="products"
            [pageSizes]="[10, 20, 50]"
            [page]="prodPage()"
            [limit]="prodLimit()"
            [total]="filteredProducts().length"
            [totalPages]="prodTotalPages()"
            (pageChange)="prodPage.set($event)"
            (limitChange)="prodLimit.set($event); prodPage.set(1)"
          />
        }

        <!-- SECTION 2: TRANSACTION-BY-TRANSACTION DETAIL LEDGER -->
        <div class="sec-head" style="margin-top: 30px;">
          <div>
            <h2>
              {{ channel === 'STORE' ? 'Store Counter Bill-by-Bill Ledger' : 'Online Order-by-Order Ledger' }}
              ({{ filteredOrders().length }})
            </h2>
            <p class="sub">Click any row to inspect exact item-by-item price reductions, wholesale cost, separate GST, raw profit &amp; margin %.</p>
          </div>
          <input
            type="search"
            class="search-inp"
            [(ngModel)]="orderSearch"
            (ngModelChange)="ordPage.set(1)"
            placeholder="Search bill/order # or customer..."
          />
        </div>

        @if (filteredOrders().length === 0) {
          <div class="empty-box">No {{ channel === 'STORE' ? 'counter bills' : 'online orders' }} recorded in this period.</div>
        } @else {
          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th></th>
                  <th>{{ channel === 'STORE' ? 'Counter Bill #' : 'Online Order #' }}</th>
                  <th>Customer &amp; Mode</th>
                  <th>Discounts Given</th>
                  <th>Net Sale (Excl. GST)</th>
                  <th>GST (Separate)</th>
                  <th>Paid (Incl. GST)</th>
                  <th>Wholesale Cost</th>
                  <th>Raw Profit</th>
                  <th>Clean Margin %</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                @for (o of pagedOrders(); track o.id) {
                  <tr class="clickable-row" (click)="toggleExpand(o.id)">
                    <td><span class="exp-ico">{{ expandedId() === o.id ? '▾' : '▸' }}</span></td>
                    <td>
                      <code>{{ o.orderNumber }}</code>
                      <div class="sub">{{ o.orderStatus }}</div>
                    </td>
                    <td>
                      <strong>{{ o.customer?.fullName || 'Walk-in Customer' }}</strong>
                      <div class="sub">{{ o.paymentMode }}</div>
                    </td>
                    <td>
                      @if ((o.totalDiscountGiven ?? 0) > 0) {
                        <span class="disc-txt">-{{ o.totalDiscountGiven | currency: o.currency : 'symbol' : '1.0-2' }}</span>
                      } @else {
                        <span class="sub">₹0</span>
                      }
                    </td>
                    <td><strong>{{ (o.netSale ?? 0) | currency: o.currency : 'symbol' : '1.0-2' }}</strong></td>
                    <td class="gst-cell">{{ (o.gstAmount ?? 0) | currency: o.currency : 'symbol' : '1.0-2' }}</td>
                    <td>{{ o.totalAmount | currency: o.currency : 'symbol' : '1.0-2' }}</td>
                    <td>{{ (o.wholesaleCost ?? 0) | currency: o.currency : 'symbol' : '1.0-2' }}</td>
                    <td>
                      <strong [class.p-ok]="(o.profit ?? 0) >= 0" [class.p-loss]="(o.profit ?? 0) < 0">
                        {{ (o.profit ?? 0) >= 0 ? '+' : '' }}{{ (o.profit ?? 0) | currency: o.currency : 'symbol' : '1.0-2' }}
                      </strong>
                    </td>
                    <td>
                      <span
                        class="margin-pill"
                        [class.m-good]="(o.marginPercent ?? 0) >= 25"
                        [class.m-mid]="(o.marginPercent ?? 0) >= 0 && (o.marginPercent ?? 0) < 25"
                        [class.m-loss]="(o.marginPercent ?? 0) < 0"
                      >
                        {{ o.marginPercent ?? 0 }}%
                      </span>
                    </td>
                    <td class="sub">{{ o.createdAt | date: 'short' }}</td>
                  </tr>

                  @if (expandedId() === o.id && o.lineDetails?.length) {
                    <tr class="detail-row">
                      <td colspan="11">
                        <div class="line-detail-box">
                          <div class="ld-title">Item-by-Item Breakdown for {{ o.orderNumber }}</div>
                          <table class="inner-tbl">
                            <thead>
                              <tr>
                                <th>Item</th>
                                <th>Qty</th>
                                <th>List Price</th>
                                <th>Actual Sold / Unit</th>
                                <th>Discount Given</th>
                                <th>Net Sale</th>
                                <th>GST</th>
                                <th>Wholesale Cost</th>
                                <th>Raw Profit</th>
                                <th>Clean Margin %</th>
                              </tr>
                            </thead>
                            <tbody>
                              @for (it of o.lineDetails; track it.id) {
                                <tr>
                                  <td><strong>{{ it.productName }}</strong> <code class="sub">{{ it.sku }}</code></td>
                                  <td>{{ it.quantity }}</td>
                                  <td>{{ it.listUnitPrice | currency: o.currency : 'symbol' : '1.0-2' }}</td>
                                  <td><strong>{{ it.effectiveUnitSold | currency: o.currency : 'symbol' : '1.0-2' }}</strong></td>
                                  <td class="disc-txt">{{ it.totalDiscount > 0 ? ('-' + (it.totalDiscount | currency: o.currency : 'symbol' : '1.0-2')) : '₹0' }}</td>
                                  <td>{{ it.netSale | currency: o.currency : 'symbol' : '1.0-2' }}</td>
                                  <td class="gst-cell">{{ it.gstAmount | currency: o.currency : 'symbol' : '1.0-2' }}</td>
                                  <td>{{ it.wholesaleCost | currency: o.currency : 'symbol' : '1.0-2' }}</td>
                                  <td [class.p-ok]="it.rawProfit >= 0" [class.p-loss]="it.rawProfit < 0">
                                    <strong>{{ it.rawProfit >= 0 ? '+' : '' }}{{ it.rawProfit | currency: o.currency : 'symbol' : '1.0-2' }}</strong>
                                  </td>
                                  <td><strong>{{ it.cleanMarginPercent }}%</strong></td>
                                </tr>
                              }
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
          <pvx-ta-pagination
            [label]="channel === 'STORE' ? 'store bills' : 'online orders'"
            [pageSizes]="[10, 20, 50]"
            [page]="ordPage()"
            [limit]="ordLimit()"
            [total]="filteredOrders().length"
            [totalPages]="ordTotalPages()"
            (pageChange)="ordPage.set($event)"
            (limitChange)="ordLimit.set($event); ordPage.set(1)"
          />
        }
      }
    </mat-card>
  `,
  styles: [
    `
      .hero { border-radius: 20px; padding: 24px 28px; color: #fff; display: flex; justify-content: space-between; align-items: center; gap: 18px; flex-wrap: wrap; margin-bottom: 18px; }
      .hero-online { background: linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #4338ca 100%); }
      .hero-store { background: linear-gradient(135deg, #064e3b 0%, #047857 55%, #059669 100%); }
      .eyebrow { display: block; font-size: 10.5px; font-weight: 800; letter-spacing: 0.14em; opacity: 0.85; }
      .hero h1 { margin: 5px 0 6px; font-size: 24px; font-weight: 800; }
      .hero p { margin: 0; font-size: 13.5px; opacity: 0.9; max-width: 660px; line-height: 1.5; }
      .hero-actions { display: flex; gap: 10px; flex-wrap: wrap; }
      .switch-btn { background: rgba(255,255,255,0.14); border: 1px solid rgba(255,255,255,0.3); color: #fff; text-decoration: none; padding: 10px 16px; border-radius: 11px; font-size: 13px; font-weight: 700; }
      .export-btn { background: #fff; color: #0f172a; border: none; padding: 10px 16px; border-radius: 11px; font-size: 13px; font-weight: 800; cursor: pointer; font-family: inherit; }

      .panel { padding: 22px; }
      .filter-bar { display: flex; justify-content: space-between; align-items: center; gap: 14px; flex-wrap: wrap; margin-bottom: 18px; }
      .presets { display: flex; gap: 6px; flex-wrap: wrap; }
      .presets button { border: 1px solid #cbd5e1; background: #fff; border-radius: 9px; padding: 7px 13px; font-size: 12.5px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .presets button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
      .date-inputs { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
      .dt-field { width: 160px; margin-bottom: -18px; }
      .state-row { display: flex; align-items: center; gap: 12px; padding: 24px 0; font-size: 13.5px; color: #475569; }

      .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-bottom: 16px; }
      .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 15px 17px; display: flex; flex-direction: column; gap: 4px; }
      .kpi-lbl { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; }
      .kpi strong { font-size: 21px; font-weight: 800; color: #0f172a; }
      .kpi small { font-size: 11.5px; color: #64748b; }
      .kpi-net { border-top: 3px solid #2563eb; }
      .kpi-gst { border-top: 3px solid #d97706; background: #fffbeb; }
      .kpi-disc { border-top: 3px solid #e11d48; }
      .kpi-cost { border-top: 3px solid #64748b; }
      .kpi-profit { border-top: 3px solid #16a34a; background: #ecfdf5; }
      .kpi-profit strong { color: #15803d; }
      .kpi-margin { border-top: 3px solid #059669; background: #f0fdf4; }
      .kpi-margin strong { color: #047857; }
      .kpi-loss { border-top-color: #dc2626 !important; background: #fef2f2 !important; }
      .kpi-loss strong { color: #dc2626 !important; }

      .pay-strip { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px 14px; margin-bottom: 20px; }
      .pay-title { font-size: 12px; font-weight: 800; color: #475569; text-transform: uppercase; }
      .pay-chip { display: inline-flex; align-items: center; gap: 6px; background: #fff; border: 1px solid #cbd5e1; border-radius: 999px; padding: 4px 12px; font-size: 12px; }
      .pay-chip strong { color: #0f172a; }
      .pay-chip span { color: #475569; }

      .sec-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin: 22px 0 12px; }
      .sec-head h2 { margin: 0 0 2px; font-size: 17px; font-weight: 800; color: #0f172a; }
      .sub { font-size: 11.5px; color: #64748b; margin: 0; }
      .search-inp { border: 1px solid #cbd5e1; border-radius: 9px; padding: 7px 12px; font-size: 13px; min-width: 220px; font-family: inherit; }
      .tbl-wrap { overflow-x: auto; }
      .prod-cell { display: flex; align-items: center; gap: 10px; }
      .thumb { width: 38px; height: 46px; object-fit: cover; border-radius: 7px; border: 1px solid #e2e8f0; flex-shrink: 0; }
      .thumb-ph { width: 38px; height: 46px; border-radius: 7px; background: #f1f5f9; color: #64748b; font-weight: 800; display: grid; place-items: center; flex-shrink: 0; }
      .gst-cell { color: #b45309; font-weight: 700; }
      .disc-txt { color: #be123c; font-weight: 700; }
      .p-ok { color: #15803d; }
      .p-loss { color: #dc2626; }
      .margin-pill { display: inline-block; font-size: 11.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; }
      .margin-pill.m-good { background: #dcfce7; color: #166534; }
      .margin-pill.m-mid { background: #fef3c7; color: #92400e; }
      .margin-pill.m-loss { background: #fee2e2; color: #991b1b; }
      .clickable-row { cursor: pointer; }
      .clickable-row:hover { background: #f8fafc; }
      .exp-ico { font-size: 13px; color: #64748b; font-weight: 800; }
      .detail-row td { background: #f8fafc; padding: 0 !important; }
      .line-detail-box { padding: 14px 18px; border-left: 4px solid #0f172a; }
      .ld-title { font-size: 12px; font-weight: 800; color: #0f172a; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.05em; }
      .inner-tbl { width: 100%; border-collapse: collapse; font-size: 12.5px; background: #fff; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0; }
      .inner-tbl th, .inner-tbl td { text-align: left; padding: 7px 10px; border-bottom: 1px solid #f1f5f9; }
      .inner-tbl th { background: #f1f5f9; font-size: 11px; color: #475569; text-transform: uppercase; }
      .empty-box { padding: 24px; text-align: center; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px; color: #64748b; font-size: 13.5px; }
    `,
  ],
})
export class ChannelAnalyticsViewComponent implements OnInit, OnChanges {
  private readonly api = inject(TenantAdminApiService);

  @Input({ required: true }) channel: 'ONLINE' | 'STORE' = 'ONLINE';

  fromDate = '';
  toDate = '';
  prodSearch = '';
  orderSearch = '';

  readonly preset = signal<'ALL' | 'TODAY' | '7D' | '30D' | 'CUSTOM'>('ALL');
  readonly loading = signal(true);
  readonly report = signal<any>(null);
  readonly expandedId = signal<string | null>(null);

  readonly prodPage = signal(1);
  readonly prodLimit = signal(10);
  readonly ordPage = signal(1);
  readonly ordLimit = signal(10);

  readonly productMargins = computed<any[]>(() => this.report()?.productMargins || []);
  readonly filteredProducts = computed(() => {
    const q = this.prodSearch.trim().toLowerCase();
    if (!q) return this.productMargins();
    return this.productMargins().filter(
      (p) => p.productName?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q),
    );
  });
  readonly prodTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredProducts().length / this.prodLimit())),
  );
  readonly pagedProducts = computed(() => {
    const start = (this.prodPage() - 1) * this.prodLimit();
    return this.filteredProducts().slice(start, start + this.prodLimit());
  });

  readonly filteredOrders = computed<any[]>(() => {
    const list: any[] = this.report()?.orders || [];
    const q = this.orderSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (o) =>
        String(o.orderNumber || '').toLowerCase().includes(q) ||
        String(o.customer?.fullName || '').toLowerCase().includes(q) ||
        String(o.paymentMode || '').toLowerCase().includes(q),
    );
  });
  readonly ordTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredOrders().length / this.ordLimit())),
  );
  readonly pagedOrders = computed(() => {
    const start = (this.ordPage() - 1) * this.ordLimit();
    return this.filteredOrders().slice(start, start + this.ordLimit());
  });

  readonly paymentModes = computed(() => {
    const map = this.report()?.paymentModeBreakdown || {};
    return Object.entries(map).map(([mode, stats]: [string, any]) => ({
      mode,
      label: mode.replace(/_/g, ' '),
      count: stats.count,
      totalInclGst: stats.totalInclGst,
    }));
  });

  thumbUrl(storageKey?: string | null): string | null {
    return resolveAssetUrl(storageKey);
  }

  toggleExpand(orderId: string): void {
    this.expandedId.set(this.expandedId() === orderId ? null : orderId);
  }

  ngOnInit(): void {
    this.load();
  }

  ngOnChanges(): void {
    this.expandedId.set(null);
    this.load();
  }

  applyPreset(kind: 'ALL' | 'TODAY' | '7D' | '30D'): void {
    this.preset.set(kind);
    const now = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    if (kind === 'ALL') {
      this.fromDate = '';
      this.toDate = '';
    } else if (kind === 'TODAY') {
      this.fromDate = fmt(now);
      this.toDate = fmt(now);
    } else if (kind === '7D') {
      const start = new Date(now.getTime() - 6 * 86400_000);
      this.fromDate = fmt(start);
      this.toDate = fmt(now);
    } else {
      const start = new Date(now.getTime() - 29 * 86400_000);
      this.fromDate = fmt(start);
      this.toDate = fmt(now);
    }
    this.load();
  }

  applyCustomDates(): void {
    this.preset.set('CUSTOM');
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api
      .getSalesReport(this.fromDate || undefined, this.toDate || undefined, undefined, this.channel)
      .subscribe({
        next: (r) => {
          this.report.set(r);
          this.prodPage.set(1);
          this.ordPage.set(1);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  exportCsv(): void {
    this.api
      .getSalesReport(this.fromDate || undefined, this.toDate || undefined, 'csv', this.channel)
      .subscribe({
        next: (res) => {
          const blob = new Blob([res.csv || ''], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = res.filename || `${this.channel.toLowerCase()}-report.csv`;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: () => {},
      });
  }
}
