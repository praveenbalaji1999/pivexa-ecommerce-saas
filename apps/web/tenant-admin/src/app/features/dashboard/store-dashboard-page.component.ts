import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { TenantAuthService } from '../../core/services/tenant-auth.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';

@Component({
  selector: 'pvx-ta-dashboard',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink, MatCardModule, MatProgressSpinnerModule, StatusPillComponent],
  template: `
    <section class="hero-bar">
      <div>
        <span class="eyebrow">MERCHANT COMMAND CENTER</span>
        <h1>Welcome back, {{ storeName() }}</h1>
        <p>Track real-time store revenue, fulfil incoming orders, and monitor stock health.</p>
      </div>
      <div class="quick-actions">
        <a routerLink="/billing" class="qa-primary">+ Store Billing (POS)</a>
        <a routerLink="/products" class="qa-ghost">+ Add Product</a>
        <a routerLink="/orders" class="qa-ghost">View Orders</a>
        <a [href]="storefrontUrl()" target="_blank" rel="noopener" class="qa-ghost">Live Store ↗</a>
        <button type="button" class="qa-icon" (click)="load()" title="Refresh">↻</button>
      </div>
    </section>

    @if (loading()) {
      <mat-card class="state"><mat-spinner diameter="26" /><span>Loading live store metrics...</span></mat-card>
    } @else if (error()) {
      <mat-card class="state"><pvx-ta-status-pill label="Error" variant="error" /><span>{{ error() }}</span></mat-card>
    } @else if (data(); as d) {
      <div class="kpi-grid">
        <article class="kpi kpi-emerald">
          <span class="kpi-label">Total Store Sales</span>
          <strong class="kpi-value">{{ d.kpis.totalSales | currency: d.currency : 'symbol' : '1.0-0' }}</strong>
          <span class="kpi-sub">Today's sales: {{ d.kpis.todaySales | currency: d.currency : 'symbol' : '1.0-0' }}</span>
        </article>

        <article class="kpi kpi-profit">
          <span class="kpi-label">Actual Net Profit</span>
          <strong class="kpi-value" [class.profit-green]="(d.kpis.netProfit ?? 0) >= 0">
            {{ (d.kpis.netProfit ?? 0) | currency: d.currency : 'symbol' : '1.0-0' }}
          </strong>
          <span class="kpi-sub">
            Wholesale Cost: {{ (d.kpis.totalWholesaleCost ?? 0) | currency: d.currency : 'symbol' : '1.0-0' }} ·
            Margin: {{ d.kpis.profitMarginPercent ?? 0 }}%
          </span>
        </article>

        <article class="kpi kpi-indigo">
          <span class="kpi-label">Customer Orders</span>
          <strong class="kpi-value">{{ d.kpis.totalOrders }}</strong>
          <span class="kpi-sub">Pending: {{ d.kpis.pendingOrders }} · Completed: {{ d.kpis.completedOrders }}</span>
        </article>

        <article class="kpi kpi-amber">
          <span class="kpi-label">Published Catalog</span>
          <strong class="kpi-value">{{ d.kpis.totalProducts }}</strong>
          <span class="kpi-sub" [class.alert]="d.kpis.lowStockProducts > 0">
            Low stock alerts: {{ d.kpis.lowStockProducts }}
          </span>
        </article>

        <article class="kpi kpi-slate">
          <span class="kpi-label">Store Customers</span>
          <strong class="kpi-value">{{ d.kpis.totalCustomers }}</strong>
          <span class="kpi-sub">Verified shopper accounts</span>
        </article>
      </div>

      @if (d.channelSplit; as cs) {
        <section class="split-panel">
          <div class="split-head">
            <div>
              <span class="split-eyebrow">SALES CHANNEL BREAKDOWN</span>
              <h2>Online Website vs. Shop Counter Sales</h2>
            </div>
            <span class="split-ratio">
              <strong class="txt-online">Online {{ cs.onlineSharePct ?? 0 }}%</strong>
              ·
              <strong class="txt-pos">Shop Counter {{ cs.posSharePct ?? 0 }}%</strong>
            </span>
          </div>

          <div class="split-meter" role="img" aria-label="Online vs Shop Counter sales split">
            <div class="meter-online" [style.width.%]="cs.onlineSharePct ?? 0"></div>
            <div class="meter-pos" [style.width.%]="cs.posSharePct ?? 0"></div>
          </div>

          <div class="channel-bar">
            <div class="ch-card online">
              <div class="ch-top">
                <span class="ch-pill online">🌐 ONLINE WEBSITE &amp; APP</span>
                <span class="ch-count">{{ cs.onlineOrders }} orders</span>
              </div>
              <p class="ch-desc">Orders placed by customers on your website or mobile app</p>
              <div class="ch-metrics">
                <div>
                  <span>Total Online Sales</span>
                  <strong>{{ cs.onlineSales | currency: d.currency : 'symbol' : '1.0-0' }}</strong>
                </div>
                <div>
                  <span>Today</span>
                  <strong>{{ (cs.todayOnlineSales ?? 0) | currency: d.currency : 'symbol' : '1.0-0' }}</strong>
                </div>
                <div>
                  <span>Online Profit</span>
                  <strong class="profit-green">{{ (cs.onlineProfit ?? 0) | currency: d.currency : 'symbol' : '1.0-0' }}</strong>
                </div>
              </div>
              <a routerLink="/online-store" class="ch-link online">Manage Online Orders →</a>
            </div>

            <div class="ch-card pos">
              <div class="ch-top">
                <span class="ch-pill pos">🏪 SHOP COUNTER (OFFLINE POS)</span>
                <span class="ch-count">{{ cs.posOrders }} bills</span>
              </div>
              <p class="ch-desc">Walk-in customers billed directly at your physical shop counter</p>
              <div class="ch-metrics">
                <div>
                  <span>Total Shop Sales</span>
                  <strong>{{ cs.posSales | currency: d.currency : 'symbol' : '1.0-0' }}</strong>
                </div>
                <div>
                  <span>Today</span>
                  <strong>{{ (cs.todayPosSales ?? 0) | currency: d.currency : 'symbol' : '1.0-0' }}</strong>
                </div>
                <div>
                  <span>Shop Profit</span>
                  <strong class="profit-green">{{ (cs.posProfit ?? 0) | currency: d.currency : 'symbol' : '1.0-0' }}</strong>
                </div>
              </div>
              <a routerLink="/billing" class="ch-link pos">Open Counter Billing →</a>
            </div>
          </div>
        </section>
      }

      <div class="shortcut-strip">
        <a routerLink="/inventory" class="shortcut-card">
          <strong>Inventory & Stock Alerts</strong>
          <span>Adjust stock levels and inspect reservations →</span>
        </a>
        <a routerLink="/growth" class="shortcut-card">
          <strong>QR Labels & AI Visualiser</strong>
          <span>Generate printable tags & fashion previews →</span>
        </a>
        <a routerLink="/settings" class="shortcut-card">
          <strong>Store Branding & Gateways</strong>
          <span>Configure Razorpay, Cashfree, COD & theme →</span>
        </a>
      </div>

      <mat-card class="panel">
        <div class="panel-head">
          <div>
            <h2>Recent Sales Activity</h2>
            <span class="panel-sub">Filter between Online Website orders and Walk-in Shop Counter bills</span>
          </div>
          <div class="recent-tools">
            <div class="recent-tabs">
              <button type="button" [class.active]="recentFilter() === 'ALL'" (click)="recentFilter.set('ALL')">All</button>
              <button type="button" [class.active]="recentFilter() === 'ONLINE'" (click)="recentFilter.set('ONLINE')">🌐 Online Website</button>
              <button type="button" [class.active]="recentFilter() === 'POS'" (click)="recentFilter.set('POS')">🏪 Shop Counter</button>
            </div>
            <a routerLink="/orders" class="panel-link">Manage All →</a>
          </div>
        </div>

        @if (filteredRecentOrders().length === 0) {
          <div class="empty-box">
            <strong>No sales in this view yet</strong>
            <p>Online website orders and shop counter bills will appear here automatically.</p>
            <a [href]="storefrontUrl()" target="_blank" rel="noopener" class="empty-cta">Open Storefront ↗</a>
          </div>
        } @else {
          <table class="tbl">
            <thead>
              <tr>
                <th>Bill / Order #</th>
                <th>Purchased From</th>
                <th>Customer</th>
                <th>Total</th>
                <th>Order Status</th>
                <th>Payment</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              @for (o of filteredRecentOrders(); track o.id) {
                <tr>
                  <td><code class="order-code">{{ o.orderNumber }}</code></td>
                  <td>
                    <span class="sale-chip" [class.pos-chip]="o.orderNumber.startsWith('POS-')" [class.online-chip]="!o.orderNumber.startsWith('POS-')">
                      {{ o.orderNumber.startsWith('POS-') ? '🏪 Shop Counter' : '🌐 Online Website' }}
                    </span>
                  </td>
                  <td><strong>{{ o.customer?.fullName || 'Guest Customer' }}</strong></td>
                  <td><strong>{{ o.totalAmount | currency: o.currency : 'symbol' : '1.0-0' }}</strong></td>
                  <td><pvx-ta-status-pill [label]="o.orderStatus" [variant]="o.orderStatus === 'DELIVERED' ? 'ok' : 'warn'" /></td>
                  <td><pvx-ta-status-pill [label]="o.paymentStatus" [variant]="o.paymentStatus === 'PAID' ? 'ok' : 'neutral'" /></td>
                  <td class="date-cell">{{ o.createdAt | date: 'medium' }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </mat-card>
    }
  `,
  styles: [
    `
      .hero-bar {
        background: radial-gradient(circle at 85% 20%, rgba(16, 185, 129, 0.28), transparent 50%),
          linear-gradient(135deg, #0c121e 0%, #1e293b 100%);
        color: #ffffff;
        border-radius: 20px;
        padding: 26px 30px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 20px;
        flex-wrap: wrap;
        margin-bottom: 22px;
        box-shadow: 0 16px 36px rgba(15, 23, 42, 0.12);
      }
      .eyebrow { display: block; font-size: 10.5px; font-weight: 700; letter-spacing: 0.15em; color: #6ee7b7; }
      .hero-bar h1 { margin: 4px 0 4px; font-size: 26px; font-weight: 800; letter-spacing: -0.02em; }
      .hero-bar p { margin: 0; font-size: 13.5px; color: #cbd5e1; }
      .quick-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .qa-primary {
        background: #10b981;
        color: #022c22;
        text-decoration: none;
        padding: 10px 18px;
        border-radius: 11px;
        font-size: 13.5px;
        font-weight: 800;
      }
      .qa-ghost {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.16);
        color: #ffffff;
        text-decoration: none;
        padding: 10px 15px;
        border-radius: 11px;
        font-size: 13px;
        font-weight: 600;
      }
      .qa-ghost:hover { background: rgba(255, 255, 255, 0.15); }
      .qa-icon {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: transparent;
        color: #ffffff;
        font-size: 16px;
        cursor: pointer;
      }

      .state { padding: 24px; display: flex; align-items: center; gap: 12px; }

      .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(225px, 1fr)); gap: 16px; margin-bottom: 18px; }
      .kpi {
        background: #ffffff;
        border: 1px solid var(--pvx-border);
        border-radius: 16px;
        padding: 20px 22px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        border-top: 3px solid #10b981;
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.03);
      }
      .kpi-emerald { border-top-color: #059669; }
      .kpi-profit { border-top-color: #16a34a; }
      .profit-green { color: #15803d !important; }
      .kpi-indigo { border-top-color: #4f46e5; }
      .kpi-amber { border-top-color: #d97706; }
      .kpi-slate { border-top-color: #0f172a; }
      .kpi-label { font-size: 11.5px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.06em; }
      .kpi-value { font-size: 28px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; }
      .kpi-sub { font-size: 12.5px; color: #475569; }
      .kpi-sub.alert { color: #b45309; font-weight: 700; }

      .split-panel { background: #ffffff; border: 1px solid var(--pvx-border); border-radius: 18px; padding: 20px 22px; margin-bottom: 18px; }
      .split-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
      .split-eyebrow { display: block; font-size: 10.5px; font-weight: 800; letter-spacing: 0.12em; color: #64748b; }
      .split-head h2 { margin: 2px 0 0; font-size: 18px; font-weight: 800; color: #0f172a; }
      .split-ratio { font-size: 13px; color: #64748b; }
      .txt-online { color: #4338ca; }
      .txt-pos { color: #047857; }
      .split-meter { height: 10px; border-radius: 999px; background: #e2e8f0; overflow: hidden; display: flex; margin-bottom: 16px; }
      .meter-online { background: #4f46e5; transition: width 0.3s ease; }
      .meter-pos { background: #10b981; transition: width 0.3s ease; }
      .channel-bar { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 14px; }
      .ch-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px 18px; display: flex; flex-direction: column; gap: 10px; }
      .ch-card.online { border-top: 3px solid #4f46e5; }
      .ch-card.pos { border-top: 3px solid #059669; }
      .ch-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      .ch-pill { font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 999px; }
      .ch-pill.online { background: #eef2ff; color: #4338ca; }
      .ch-pill.pos { background: #ecfdf5; color: #047857; }
      .ch-desc { margin: 0; font-size: 12.5px; color: #64748b; }
      .ch-metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; }
      .ch-metrics span { display: block; font-size: 10.5px; font-weight: 700; color: #64748b; text-transform: uppercase; }
      .ch-metrics strong { font-size: 16px; font-weight: 800; color: #0f172a; }
      .ch-link { font-size: 12.5px; font-weight: 700; text-decoration: none; align-self: flex-start; }
      .ch-link.online { color: #4338ca; }
      .ch-link.pos { color: #047857; }
      .ch-count { font-size: 12px; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: #ffffff; border: 1px solid #e2e8f0; color: #334155; }
      .recent-tools { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
      .recent-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
      .recent-tabs button { border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; padding: 5px 11px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .recent-tabs button.active { background: #0f172a; color: #fff; border-color: #0f172a; }

      .shortcut-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; margin-bottom: 20px; }
      .shortcut-card {
        background: #ffffff;
        border: 1px solid var(--pvx-border);
        border-radius: 14px;
        padding: 16px 18px;
        text-decoration: none;
        color: #0f172a;
        transition: border-color 0.15s ease, transform 0.15s ease;
      }
      .shortcut-card:hover { border-color: #059669; transform: translateY(-2px); }
      .shortcut-card strong { display: block; font-size: 14px; font-weight: 700; margin-bottom: 3px; }
      .shortcut-card span { font-size: 12.5px; color: #64748b; }

      .panel { padding: 24px; }
      .panel-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 18px; }
      .panel-head h2 { margin: 0 0 2px; font-size: 17px; font-weight: 700; }
      .panel-sub { font-size: 12.5px; color: #64748b; }
      .panel-link { font-size: 12.5px; font-weight: 700; color: #059669; text-decoration: none; }
      .order-code { background: #f1f5f9; padding: 3px 8px; border-radius: 6px; font-size: 12px; font-weight: 700; }
      .sale-chip { font-size: 10.5px; font-weight: 800; padding: 3px 8px; border-radius: 999px; white-space: nowrap; }
      .online-chip { background: #eef2ff; color: #4338ca; }
      .pos-chip { background: #ecfdf5; color: #047857; }
      .date-cell { color: #64748b; font-size: 12.5px; }

      .empty-box {
        text-align: center;
        padding: 36px 20px;
        background: #f8fafc;
        border: 1px dashed #cbd5e1;
        border-radius: 14px;
      }
      .empty-box strong { display: block; font-size: 16px; margin-bottom: 6px; }
      .empty-box p { margin: 0 0 16px; color: #64748b; font-size: 13.5px; }
      .empty-cta {
        display: inline-block;
        background: #0f172a;
        color: #ffffff;
        text-decoration: none;
        padding: 10px 18px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 700;
      }
    `,
  ],
})
export class StoreDashboardPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly auth = inject(TenantAuthService);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly data = signal<any>(null);
  readonly recentFilter = signal<'ALL' | 'ONLINE' | 'POS'>('ALL');
  readonly filteredRecentOrders = computed(() => {
    const list: any[] = this.data()?.recentOrders || [];
    const mode = this.recentFilter();
    if (mode === 'ONLINE') return list.filter((o) => !String(o.orderNumber || '').startsWith('POS-'));
    if (mode === 'POS') return list.filter((o) => String(o.orderNumber || '').startsWith('POS-'));
    return list;
  });

  storeName(): string {
    return this.auth.user()?.memberships?.[0]?.businessName || 'Your Store';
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
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getDashboard().subscribe({
      next: (res) => {
        this.data.set(res);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.error?.message || 'Unable to load store dashboard.');
        this.loading.set(false);
      },
    });
  }
}
