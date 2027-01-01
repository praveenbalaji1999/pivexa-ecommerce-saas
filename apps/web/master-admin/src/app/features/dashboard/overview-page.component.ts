import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PlatformAnalyticsDto } from '@pivexa/api-contracts';
import { MasterAdminApiService } from '../../core/services/master-admin-api.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';

@Component({
  selector: 'pvx-ma-overview',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink, MatCardModule, MatProgressSpinnerModule, StatusPillComponent],
  template: `
    <div class="page-head">
      <div>
        <span class="eyebrow">EXECUTIVE TELEMETRY</span>
        <h1>Platform Overview & Revenue Analytics</h1>
        <p>Live PostgreSQL metrics across all registered tenants, subscription tiers, and PIVEXA SaaS billing.</p>
      </div>
      <div class="head-actions">
        <a routerLink="/tenants" class="btn-secondary">Manage Tenants</a>
        <button type="button" class="btn-primary" (click)="load()" [disabled]="loading()">Refresh Data</button>
      </div>
    </div>

    @if (loading()) {
      <mat-card class="state-card">
        <mat-spinner diameter="28" />
        <span>Loading live platform analytics...</span>
      </mat-card>
    } @else if (error()) {
      <mat-card class="state-card error">
        <pvx-ma-status-pill label="Error" variant="error" />
        <span>{{ error() }}</span>
        <button type="button" class="btn-secondary" (click)="load()">Retry</button>
      </mat-card>
    } @else if (analytics(); as a) {
      <section class="hero-banner">
        <div class="hero-stat">
          <span class="hero-label">MONTHLY RECURRING REVENUE (MRR)</span>
          <strong class="hero-value">{{ a.revenue.mrr | currency: a.revenue.currency : 'symbol' : '1.0-0' }}</strong>
          <span class="hero-sub">Projected ARR: {{ a.revenue.arr | currency: a.revenue.currency : 'symbol' : '1.0-0' }}</span>
        </div>
        <div class="hero-metrics">
          <div class="mini-stat">
            <span>Total Stores</span>
            <strong>{{ a.tenants.total }}</strong>
          </div>
          <div class="mini-stat">
            <span>Active Subscribers</span>
            <strong>{{ a.subscriptions.totalSubscribers }}</strong>
          </div>
          <div class="mini-stat">
            <span>Renewal Health</span>
            <strong>{{ a.revenue.renewalSuccessRatePercent }}%</strong>
          </div>
        </div>
      </section>

      <div class="kpi-grid">
        <article class="kpi accent-indigo">
          <span class="kpi-label">Active & Trial Stores</span>
          <strong class="kpi-value">{{ a.tenants.active + a.tenants.trial }}</strong>
          <span class="kpi-meta">Active: {{ a.tenants.active }} · Trial: {{ a.tenants.trial }}</span>
        </article>
        <article class="kpi accent-amber">
          <span class="kpi-label">Suspended / Expired</span>
          <strong class="kpi-value">{{ a.tenants.suspended + a.tenants.expired }}</strong>
          <span class="kpi-meta">Suspended: {{ a.tenants.suspended }} · Expired: {{ a.tenants.expired }}</span>
        </article>
        <article class="kpi accent-emerald">
          <span class="kpi-label">Subscription Momentum</span>
          <strong class="kpi-value">+{{ a.subscriptions.newLast30Days }}</strong>
          <span class="kpi-meta">New (30d) · Renewals due (7d): {{ a.subscriptions.renewalsDueNext7Days }}</span>
        </article>
        <article class="kpi accent-rose">
          <span class="kpi-label">Failed Billing Attempts</span>
          <strong class="kpi-value">{{ a.revenue.failedPaymentsCount }}</strong>
          <span class="kpi-meta">Failure rate: {{ a.revenue.paymentFailureRatePercent }}%</span>
        </article>
      </div>

      <div class="tables-grid">
        <mat-card class="panel">
          <div class="panel-head">
            <div>
              <h2>Plan-Wise Subscriber Distribution</h2>
              <span class="panel-sub">Active tenant adoption across configurable subscription tiers</span>
            </div>
            <a routerLink="/plans" class="panel-link">Configure Plans →</a>
          </div>
          @if (a.planDistribution.length === 0) {
            <p class="empty">No subscription plans configured yet.</p>
          } @else {
            <div class="dist-list">
              @for (p of a.planDistribution; track p.planId) {
                <div class="dist-row">
                  <div class="dist-top">
                    <div>
                      <strong>{{ p.planName }}</strong>
                      <code>{{ p.planCode }}</code>
                    </div>
                    <span class="dist-count">{{ p.subscriberCount }} subscribers</span>
                  </div>
                  <div class="bar-track">
                    <div class="bar-fill" [style.width.%]="planPercent(p.subscriberCount, a.subscriptions.totalSubscribers)"></div>
                  </div>
                </div>
              }
            </div>
          }
        </mat-card>

        <mat-card class="panel">
          <div class="panel-head">
            <div>
              <h2>Recent Tenant Registrations</h2>
              <span class="panel-sub">Latest independent merchants onboarded onto PIVEXA</span>
            </div>
            <a routerLink="/tenants" class="panel-link">View All →</a>
          </div>
          @if (a.recentRegistrations.length === 0) {
            <p class="empty">No businesses registered yet.</p>
          } @else {
            <table class="data-table">
              <thead>
                <tr>
                  <th>Business</th>
                  <th>Status</th>
                  <th>Registered</th>
                </tr>
              </thead>
              <tbody>
                @for (t of a.recentRegistrations; track t.id) {
                  <tr>
                    <td>
                      <div class="biz-cell">
                        <span class="biz-avatar">{{ t.businessName.slice(0, 1).toUpperCase() }}</span>
                        <div>
                          <strong>{{ t.businessName }}</strong>
                          <div class="sub-text">{{ t.email }}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <pvx-ma-status-pill [label]="t.status" [variant]="statusVariant(t.status)" />
                    </td>
                    <td class="date-cell">{{ t.createdAt | date: 'mediumDate' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </mat-card>
      </div>
    }
  `,
  styles: [
    `
      .page-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 24px; flex-wrap: wrap; }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pvx-accent); }
      .page-head h1 { margin: 4px 0 4px; font-size: 26px; font-weight: 800; letter-spacing: -0.02em; }
      .page-head p { margin: 0; color: var(--pvx-muted); font-size: 14px; }
      .head-actions { display: flex; gap: 10px; }
      .btn-primary, .btn-secondary {
        padding: 10px 18px;
        border-radius: 11px;
        font-size: 13.5px;
        font-weight: 600;
        text-decoration: none;
        cursor: pointer;
        font-family: inherit;
      }
      .btn-primary { background: #0f172a; color: #ffffff; border: 1px solid #0f172a; }
      .btn-primary:hover { background: #1e293b; }
      .btn-secondary { background: #ffffff; color: #0f172a; border: 1px solid #cbd5e1; }
      .btn-secondary:hover { background: #f8fafc; }

      .state-card { padding: 28px; display: flex; align-items: center; gap: 14px; }

      .hero-banner {
        background: radial-gradient(circle at 85% 20%, rgba(99, 102, 241, 0.35), transparent 50%),
          linear-gradient(135deg, #090d16 0%, #1e1b4b 100%);
        color: #ffffff;
        border-radius: 20px;
        padding: 28px 32px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 24px;
        flex-wrap: wrap;
        margin-bottom: 20px;
        box-shadow: 0 18px 40px rgba(15, 23, 42, 0.14);
      }
      .hero-label { display: block; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: #a5b4fc; }
      .hero-value { display: block; font-size: clamp(30px, 3.6vw, 42px); font-weight: 800; margin: 6px 0; letter-spacing: -0.02em; }
      .hero-sub { font-size: 13.5px; color: #cbd5e1; }
      .hero-metrics { display: flex; gap: 14px; flex-wrap: wrap; }
      .mini-stat {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 14px;
        padding: 14px 20px;
        min-width: 138px;
      }
      .mini-stat span { display: block; font-size: 11px; color: #cbd5e1; margin-bottom: 4px; }
      .mini-stat strong { font-size: 22px; font-weight: 800; }

      .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 16px; margin-bottom: 22px; }
      .kpi {
        background: #ffffff;
        border: 1px solid var(--pvx-border);
        border-radius: 16px;
        padding: 20px 22px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        border-top: 3px solid #6366f1;
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.03);
      }
      .accent-indigo { border-top-color: #4f46e5; }
      .accent-amber { border-top-color: #d97706; }
      .accent-emerald { border-top-color: #059669; }
      .accent-rose { border-top-color: #e11d48; }
      .kpi-label { font-size: 11.5px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.06em; }
      .kpi-value { font-size: 28px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; }
      .kpi-meta { font-size: 12.5px; color: #475569; }

      .tables-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(400px, 1fr)); gap: 18px; }
      .panel { padding: 24px; }
      .panel-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 18px; }
      .panel-head h2 { margin: 0 0 2px; font-size: 17px; font-weight: 700; }
      .panel-sub { font-size: 12.5px; color: #64748b; }
      .panel-link { font-size: 12.5px; font-weight: 700; color: var(--pvx-accent); text-decoration: none; white-space: nowrap; }

      .dist-list { display: flex; flex-direction: column; gap: 16px; }
      .dist-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; font-size: 13.5px; }
      .dist-top code { margin-left: 8px; font-size: 11px; background: #f1f5f9; padding: 2px 7px; border-radius: 6px; color: #475569; }
      .dist-count { font-weight: 700; color: #0f172a; font-size: 13px; }
      .bar-track { height: 8px; border-radius: 999px; background: #f1f5f9; overflow: hidden; }
      .bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #4f46e5, #818cf8); min-width: 6px; }

      .biz-cell { display: flex; align-items: center; gap: 10px; }
      .biz-avatar {
        width: 32px;
        height: 32px;
        border-radius: 9px;
        background: #eef2ff;
        color: #4f46e5;
        font-weight: 800;
        font-size: 13px;
        display: grid;
        place-items: center;
        flex-shrink: 0;
      }
      .sub-text { font-size: 12px; color: #64748b; }
      .date-cell { color: #475569; font-size: 12.5px; white-space: nowrap; }
      .empty { color: #64748b; font-size: 13.5px; margin: 8px 0 0; }
    `,
  ],
})
export class OverviewPageComponent implements OnInit {
  private readonly api = inject(MasterAdminApiService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly analytics = signal<PlatformAnalyticsDto | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getAnalytics().subscribe({
      next: (data) => {
        this.analytics.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.error?.message || 'Unable to load platform analytics.');
        this.loading.set(false);
      },
    });
  }

  planPercent(count: number, total: number): number {
    if (!total || total <= 0) return count > 0 ? 100 : 0;
    return Math.min(100, Math.round((count / total) * 100));
  }

  statusVariant(status: string): 'neutral' | 'ok' | 'warn' | 'error' {
    if (status === 'ACTIVE') return 'ok';
    if (status === 'TRIAL' || status === 'GRACE_PERIOD' || status === 'PENDING') return 'warn';
    if (status === 'SUSPENDED' || status === 'BLOCKED' || status === 'EXPIRED') return 'error';
    return 'neutral';
  }
}
