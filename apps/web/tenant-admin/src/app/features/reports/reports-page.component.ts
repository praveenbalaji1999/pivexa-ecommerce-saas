import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { PaginationBarComponent } from '../../shared/components/pagination-bar.component';
import { resolveAssetUrl } from '../../shared/utils/media.util';

@Component({
  selector: 'pvx-ta-reports',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    PaginationBarComponent,
  ],
  template: `
    <div class="head">
      <div>
        <h1>Store Sales &amp; Product Profit Reports</h1>
        <p>Track exact individual product profit margins, negotiated discounts, and Online vs. Counter POS earnings.</p>
      </div>
      <button mat-flat-button color="primary" (click)="exportCsv()">Export Sales CSV</button>
    </div>

    <mat-card class="panel">
      <div class="filters">
        <mat-form-field appearance="outline"><mat-label>From Date</mat-label><input matInput type="date" [(ngModel)]="fromDate" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>To Date</mat-label><input matInput type="date" [(ngModel)]="toDate" /></mat-form-field>
        <button mat-stroked-button (click)="load()">Apply Filter</button>
      </div>

      @if (report(); as r) {
        <div class="kpis">
          <div class="kpi-box"><span>Total Orders</span><strong>{{ r.orderCount }}</strong></div>
          <div class="kpi-box"><span>Gross Sales (Incl. Tax)</span><strong>{{ r.grossSales | currency: 'INR' : 'symbol' : '1.0-2' }}</strong></div>
          <div class="kpi-box"><span>Wholesale Cost (COGS)</span><strong>{{ (r.totalWholesaleCost ?? 0) | currency: 'INR' : 'symbol' : '1.0-2' }}</strong></div>
          <div class="kpi-box profit">
            <span>Net Profit ({{ r.profitMarginPercent ?? 0 }}%)</span>
            <strong>{{ (r.totalProfit ?? 0) | currency: 'INR' : 'symbol' : '1.0-2' }}</strong>
          </div>
          @if (r.channelSplit; as cs) {
            <div class="kpi-box online">
              <span>🌐 Online Sales ({{ cs.onlineOrders }} Orders · Incl. GST)</span>
              <strong>{{ cs.onlineSales | currency: 'INR' : 'symbol' : '1.0-2' }}</strong>
              <div class="kpi-sub-profit">Profit (Excl. GST): <b>{{ (cs.onlineProfit ?? 0) | currency: 'INR' : 'symbol' : '1.0-2' }}</b></div>
            </div>
            <div class="kpi-box pos">
              <span>🏪 Store Sales ({{ cs.posOrders }} Bills · Incl. GST)</span>
              <strong>{{ cs.posSales | currency: 'INR' : 'symbol' : '1.0-2' }}</strong>
              <div class="kpi-sub-profit">Profit (Excl. GST): <b>{{ (cs.posProfit ?? 0) | currency: 'INR' : 'symbol' : '1.0-2' }}</b></div>
            </div>
          }
        </div>

        <!-- INDIVIDUAL PRODUCT PROFIT & MARGIN BREAKDOWN -->
        <div class="sec-head">
          <div>
            <h2>Individual Product Profit &amp; Margin Breakdown ({{ productMargins().length }})</h2>
            <p class="sub">Actual net profit per product after all per-customer negotiated prices and counter discounts.</p>
          </div>
          <input
            type="search"
            class="search-inp"
            [(ngModel)]="prodSearch"
            (ngModelChange)="prodPage.set(1)"
            placeholder="Search product or SKU..."
          />
        </div>

        @if (filteredProductMargins().length === 0) {
          <p class="empty">No product sales recorded in this date range yet.</p>
        } @else {
          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Channel (Online / Store)</th>
                  <th>Units Sold</th>
                  <th>Wholesale Cost / Unit</th>
                  <th>Avg Sold Price</th>
                  <th>Net Sales</th>
                  <th>Total Cost</th>
                  <th>Total Profit</th>
                  <th>Margin %</th>
                </tr>
              </thead>
              <tbody>
                @for (pm of pagedProductMargins(); track pm.productId) {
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
                    <td>
                      <div class="ch-stack">
                        @if (pm.onlineUnits > 0) {
                          <span class="ch-badge ch-online">🌐 Online ({{ pm.onlineUnits }})</span>
                        }
                        @if (pm.storeUnits > 0) {
                          <span class="ch-badge ch-pos">🏪 Store ({{ pm.storeUnits }})</span>
                        }
                      </div>
                    </td>
                    <td><strong>{{ pm.unitsSold }}</strong></td>
                    <td>{{ pm.unitCost | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                    <td>
                      <strong>{{ pm.avgSoldPrice | currency: 'INR' : 'symbol' : '1.0-2' }}</strong>
                      @if (pm.discountGiven > 0) {
                        <div class="sub">Disc: -{{ pm.discountGiven | currency: 'INR' : 'symbol' : '1.0-0' }}</div>
                      }
                    </td>
                    <td>{{ pm.netRevenue | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                    <td>{{ pm.totalWholesaleCost | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                    <td>
                      <strong [class.p-ok]="pm.totalProfit >= 0" [class.p-loss]="pm.totalProfit < 0">
                        {{ pm.totalProfit >= 0 ? '+' : '' }}{{ pm.totalProfit | currency: 'INR' : 'symbol' : '1.0-2' }}
                      </strong>
                      <div class="sub">Avg {{ pm.avgProfitPerUnit >= 0 ? '+' : '' }}{{ pm.avgProfitPerUnit | currency: 'INR' : 'symbol' : '1.0-0' }}/unit</div>
                    </td>
                    <td>
                      <span class="margin-pill" [class.m-good]="pm.marginPercent >= 25" [class.m-mid]="pm.marginPercent >= 0 && pm.marginPercent < 25" [class.m-loss]="pm.marginPercent < 0">
                        {{ pm.marginPercent }}%
                      </span>
                      @if (pm.roiPercent) {
                        <div class="sub">ROI {{ pm.roiPercent }}%</div>
                      }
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
            [total]="filteredProductMargins().length"
            [totalPages]="prodTotalPages()"
            (pageChange)="prodPage.set($event)"
            (limitChange)="prodLimit.set($event); prodPage.set(1)"
          />
        }

        <!-- ORDER-BY-ORDER LEDGER -->
        @if (r.orders?.length) {
          <div class="sec-head" style="margin-top: 28px;">
            <div class="ord-head-row">
              <div>
                <h2>Order-by-Order Profit Ledger ({{ filteredOrders().length }})</h2>
                <p class="sub">Both Online and Store sales listed with a clear Online / Store channel column.</p>
              </div>
              <div class="ch-tabs">
                <button type="button" [class.active]="ordChannel() === 'ALL'" (click)="ordChannel.set('ALL'); ordPage.set(1)">All</button>
                <button type="button" [class.active]="ordChannel() === 'ONLINE'" (click)="ordChannel.set('ONLINE'); ordPage.set(1)">🌐 Online</button>
                <button type="button" [class.active]="ordChannel() === 'STORE'" (click)="ordChannel.set('STORE'); ordPage.set(1)">🏪 Store</button>
              </div>
            </div>
          </div>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th>Bill / Order #</th>
                  <th>Channel</th>
                  <th>Sold Price (Net)</th>
                  <th>Wholesale Cost</th>
                  <th>Actual Profit</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                @for (o of pagedOrders(); track o.id) {
                  <tr>
                    <td><code>{{ o.orderNumber }}</code></td>
                    <td>
                      <span class="ch-badge" [class.ch-pos]="o.orderNumber.startsWith('POS-')" [class.ch-online]="!o.orderNumber.startsWith('POS-')">
                        {{ o.orderNumber.startsWith('POS-') ? '🏪 Store' : '🌐 Online' }}
                      </span>
                    </td>
                    <td><strong>{{ (o.netSale ?? o.totalAmount) | currency: o.currency : 'symbol' : '1.0-2' }}</strong></td>
                    <td>{{ (o.wholesaleCost ?? 0) | currency: o.currency : 'symbol' : '1.0-2' }}</td>
                    <td>
                      <strong [class.p-ok]="(o.profit ?? 0) >= 0" [class.p-loss]="(o.profit ?? 0) < 0">
                        {{ (o.profit ?? 0) >= 0 ? '+' : '' }}{{ (o.profit ?? 0) | currency: o.currency : 'symbol' : '1.0-2' }}
                      </strong>
                      <span class="sub"> ({{ o.marginPercent ?? 0 }}%)</span>
                    </td>
                    <td>{{ o.orderStatus }}</td>
                    <td>{{ o.createdAt | date: 'short' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <pvx-ta-pagination
            label="orders"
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
      .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; flex-wrap: wrap; margin-bottom: 16px; }
      .head h1 { margin: 0 0 4px; font-size: 24px; }
      .head p { margin: 0; color: #475569; font-size: 14px; }
      .panel { padding: 22px; }
      .filters { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-bottom: 16px; }
      .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 12px; }
      .kpi-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px; }
      .kpi-box.online { border-left: 4px solid #4f46e5; }
      .kpi-box.pos { border-left: 4px solid #059669; }
      .kpi-box.profit { border-left: 4px solid #16a34a; background: #ecfdf5; }
      .sec-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin: 24px 0 12px; }
      .sec-head h2 { margin: 0 0 2px; font-size: 17px; font-weight: 800; }
      .search-inp { border: 1px solid #cbd5e1; border-radius: 9px; padding: 7px 12px; font-size: 13px; min-width: 210px; font-family: inherit; }
      .tbl-wrap { overflow-x: auto; }
      .prod-cell { display: flex; align-items: center; gap: 10px; }
      .thumb { width: 38px; height: 46px; object-fit: cover; border-radius: 7px; border: 1px solid #e2e8f0; flex-shrink: 0; }
      .thumb-ph { width: 38px; height: 46px; border-radius: 7px; background: #f1f5f9; color: #64748b; font-weight: 800; display: grid; place-items: center; flex-shrink: 0; }
      .p-ok { color: #15803d; }
      .p-loss { color: #dc2626; }
      .margin-pill { display: inline-block; font-size: 11.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; }
      .margin-pill.m-good { background: #dcfce7; color: #166534; }
      .margin-pill.m-mid { background: #fef3c7; color: #92400e; }
      .margin-pill.m-loss { background: #fee2e2; color: #991b1b; }
      .sub { font-size: 11.5px; color: #64748b; margin: 0; }
      .empty { font-size: 13px; color: #64748b; padding: 12px 0; }
      .kpi-box span { display: block; font-size: 11.5px; font-weight: 700; color: #64748b; text-transform: uppercase; }
      .kpi-box strong { font-size: 20px; font-weight: 800; }
      .kpi-sub-profit { margin-top: 4px; font-size: 12px; color: #15803d; font-weight: 600; }
      .ch-badge { font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; white-space: nowrap; }
      .ch-online { background: #eef2ff; color: #4338ca; }
      .ch-pos { background: #ecfdf5; color: #047857; }
      .ch-stack { display: flex; flex-wrap: wrap; gap: 5px; }
      .ord-head-row { width: 100%; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; }
      .ch-tabs { display: flex; gap: 6px; }
      .ch-tabs button { border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; padding: 5px 11px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .ch-tabs button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
    `,
  ],
})
export class ReportsPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  fromDate = '';
  toDate = '';
  prodSearch = '';
  readonly report = signal<any>(null);

  readonly prodPage = signal(1);
  readonly prodLimit = signal(10);
  readonly ordPage = signal(1);
  readonly ordLimit = signal(10);
  readonly ordChannel = signal<'ALL' | 'ONLINE' | 'STORE'>('ALL');

  readonly productMargins = computed<any[]>(() => this.report()?.productMargins || []);
  readonly filteredProductMargins = computed(() => {
    const q = this.prodSearch.trim().toLowerCase();
    if (!q) return this.productMargins();
    return this.productMargins().filter(
      (p) => p.productName?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q),
    );
  });
  readonly prodTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredProductMargins().length / this.prodLimit())),
  );
  readonly pagedProductMargins = computed(() => {
    const start = (this.prodPage() - 1) * this.prodLimit();
    return this.filteredProductMargins().slice(start, start + this.prodLimit());
  });

  readonly filteredOrders = computed<any[]>(() => {
    const list: any[] = this.report()?.orders || [];
    const ch = this.ordChannel();
    if (ch === 'ONLINE') return list.filter((o) => !String(o.orderNumber || '').startsWith('POS-'));
    if (ch === 'STORE') return list.filter((o) => String(o.orderNumber || '').startsWith('POS-'));
    return list;
  });
  readonly ordTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredOrders().length / this.ordLimit())),
  );
  readonly pagedOrders = computed(() => {
    const start = (this.ordPage() - 1) * this.ordLimit();
    return this.filteredOrders().slice(start, start + this.ordLimit());
  });

  thumbUrl(storageKey?: string | null): string | null {
    return resolveAssetUrl(storageKey);
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.getSalesReport(this.fromDate || undefined, this.toDate || undefined).subscribe({
      next: (r) => {
        this.report.set(r);
        this.prodPage.set(1);
        this.ordPage.set(1);
      },
      error: () => {},
    });
  }

  exportCsv(): void {
    this.api.getSalesReport(this.fromDate || undefined, this.toDate || undefined, 'csv').subscribe({
      next: (res) => {
        const blob = new Blob([res.csv || ''], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = res.filename || 'sales-report.csv';
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => {},
    });
  }
}
