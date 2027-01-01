import { DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subscription } from 'rxjs';
import { TenantAdminApiService } from '../core/services/tenant-admin-api.service';
import { TenantAuthService } from '../core/services/tenant-auth.service';
import { TenantRealtimeService } from '../core/services/tenant-realtime.service';

@Component({
  selector: 'pvx-ta-shell',
  standalone: true,
  imports: [DatePipe, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark">P</div>
          <div>
            <span class="brand-title">PIVEXA</span>
            <span class="brand-sub">Merchant Studio</span>
          </div>
        </div>

        <div class="store-pill">
          <span class="live-dot"></span>
          <div class="store-pill-copy">
            <strong>{{ storeName() }}</strong>
            <span>Active Storefront</span>
          </div>
        </div>

        <div class="nav-section">
          <span class="nav-label">SALES CHANNELS</span>
          <nav class="nav">
            <a routerLink="/dashboard" routerLinkActive="active">Dashboard Overview</a>
            <a routerLink="/online-store" routerLinkActive="active">Online Store (Web &amp; App)</a>
            <a routerLink="/billing" routerLinkActive="active">Offline Store (POS Billing)</a>
          </nav>
        </div>

        <div class="nav-section">
          <span class="nav-label">CATALOG &amp; ORDERS</span>
          <nav class="nav">
            <a routerLink="/products" routerLinkActive="active">Products &amp; Categories</a>
            <a routerLink="/inventory" routerLinkActive="active">Inventory</a>
            <a routerLink="/orders" routerLinkActive="active">All Orders &amp; Refunds</a>
            <a routerLink="/customers" routerLinkActive="active">Customers &amp; Coupons</a>
            <a routerLink="/reviews" routerLinkActive="active">Product Reviews</a>
          </nav>
        </div>

        <div class="nav-section">
          <span class="nav-label">ANALYTICS &amp; REPORTS</span>
          <nav class="nav">
            <a routerLink="/reports/online" routerLinkActive="active">🌐 Online Reports</a>
            <a routerLink="/reports/store" routerLinkActive="active">🏪 Store Reports</a>
          </nav>
        </div>

        <div class="nav-section">
          <span class="nav-label">GROWTH &amp; OPERATIONS</span>
          <nav class="nav">
            <a routerLink="/growth" routerLinkActive="active">QR, AI &amp; Instagram</a>
            <a routerLink="/staff" routerLinkActive="active">Staff &amp; Permissions</a>
            <a routerLink="/settings" routerLinkActive="active">Store, Payments &amp; Plan</a>
          </nav>
        </div>

        <div class="sidebar-foot">
          <a [href]="storefrontUrl()" target="_blank" rel="noopener" class="store-launch">
            <span>Open Live Storefront</span>
            <span>↗</span>
          </a>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <div class="top-left">
            <span class="workspace-title">{{ storeName() }}</span>
            <span class="role-badge">MERCHANT ADMIN</span>
          </div>
          <div class="top-right">
            <div class="notif-wrap">
              <button
                type="button"
                class="bell-btn"
                title="Store Alerts & Notifications"
                (click)="toggleNotifications()"
              >
                <span aria-hidden="true">🔔</span>
                @if (unreadCount() > 0) {
                  <span class="bell-badge">{{ unreadCount() > 99 ? '99+' : unreadCount() }}</span>
                }
              </button>

              @if (notifOpen()) {
                <div class="notif-popover">
                  <div class="notif-head">
                    <strong>Store Notifications</strong>
                    <div class="notif-head-actions">
                      @if (unreadCount() > 0) {
                        <button type="button" (click)="markAllRead()">Mark all read</button>
                      }
                      <button type="button" (click)="notifOpen.set(false)">✕</button>
                    </div>
                  </div>
                  @if (notifLoading()) {
                    <div class="notif-empty">Loading notifications...</div>
                  } @else if (notifications().length === 0) {
                    <div class="notif-empty">All caught up! New order, review &amp; stock alerts appear here.</div>
                  } @else {
                    <div class="notif-list">
                      @for (n of notifications(); track n.id) {
                        <div class="notif-item" [class.unread]="!n.readAt" (click)="markOneRead(n)">
                          <div class="notif-title-row">
                            <strong>{{ n.title }}</strong>
                            @if (!n.readAt) { <span class="unread-dot"></span> }
                          </div>
                          <p>{{ n.body }}</p>
                          <span class="notif-time">{{ n.createdAt | date: 'short' }}</span>
                        </div>
                      }
                    </div>
                  }
                </div>
              }
            </div>
            <a [href]="storefrontUrl()" target="_blank" rel="noopener" class="visit-btn">Visit Store ↗</a>
            @if (auth.user(); as user) {
              <div class="user-chip">
                <span class="avatar">{{ initials(user.fullName || user.email) }}</span>
                <span class="user-email">{{ user.email }}</span>
              </div>
            }
            <button type="button" class="signout-btn" (click)="auth.logout()">Sign Out</button>
          </div>
        </header>

        <main class="content">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: [
    `
      .shell { display: flex; min-height: 100vh; background: var(--pvx-bg); }
      .sidebar {
        width: 266px;
        flex-shrink: 0;
        background: linear-gradient(180deg, #0c121e 0%, #111827 100%);
        color: #f8fafc;
        padding: 22px 15px;
        display: flex;
        flex-direction: column;
        gap: 20px;
        border-right: 1px solid rgba(255, 255, 255, 0.06);
      }
      .brand { display: flex; align-items: center; gap: 11px; padding: 0 6px; }
      .brand-mark {
        width: 36px;
        height: 36px;
        border-radius: 10px;
        background: linear-gradient(135deg, #10b981 0%, #059669 60%, #b45309 100%);
        color: #ffffff;
        font-weight: 800;
        font-size: 17px;
        display: grid;
        place-items: center;
      }
      .brand-title { display: block; font-size: 17px; font-weight: 800; letter-spacing: 0.14em; }
      .brand-sub { display: block; font-size: 11px; color: #94a3b8; }

      .store-pill {
        display: flex;
        align-items: center;
        gap: 10px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 12px;
        padding: 10px 12px;
      }
      .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.2); flex-shrink: 0; }
      .store-pill-copy { min-width: 0; }
      .store-pill-copy strong { display: block; font-size: 13px; color: #ffffff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .store-pill-copy span { display: block; font-size: 11px; color: #94a3b8; }

      .nav-label {
        display: block;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.14em;
        color: #64748b;
        padding: 0 11px;
        margin-bottom: 8px;
      }
      .nav { display: flex; flex-direction: column; gap: 3px; }
      .nav a {
        color: #cbd5e1;
        text-decoration: none;
        padding: 10px 12px;
        border-radius: 10px;
        font-size: 13.5px;
        font-weight: 500;
        transition: background 0.15s ease, color 0.15s ease;
      }
      .nav a:hover { background: rgba(255, 255, 255, 0.06); color: #ffffff; }
      .nav a.active {
        background: linear-gradient(90deg, rgba(16, 185, 129, 0.22) 0%, rgba(16, 185, 129, 0.08) 100%);
        color: #ffffff;
        font-weight: 600;
        box-shadow: inset 3px 0 0 #10b981;
      }

      .sidebar-foot { margin-top: auto; padding-top: 14px; border-top: 1px solid rgba(255, 255, 255, 0.08); }
      .store-launch {
        display: flex;
        justify-content: space-between;
        align-items: center;
        text-decoration: none;
        background: linear-gradient(135deg, #10b981, #059669);
        color: #ffffff;
        padding: 11px 14px;
        border-radius: 11px;
        font-size: 13px;
        font-weight: 700;
      }
      .store-launch:hover { filter: brightness(1.06); }

      .main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
      .topbar {
        position: sticky;
        top: 0;
        z-index: 20;
        height: 66px;
        background: rgba(255, 255, 255, 0.92);
        backdrop-filter: blur(12px);
        border-bottom: 1px solid var(--pvx-border);
        padding: 0 28px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
      }
      .top-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
      .workspace-title { font-size: 15px; font-weight: 700; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .role-badge {
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.08em;
        padding: 3px 8px;
        border-radius: 999px;
      }
      .top-right { display: flex; align-items: center; gap: 12px; }
      .notif-wrap { position: relative; }
      .bell-btn {
        position: relative;
        width: 36px;
        height: 36px;
        border-radius: 10px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        cursor: pointer;
        display: grid;
        place-items: center;
        font-size: 16px;
      }
      .bell-btn:hover { background: #f8fafc; border-color: #94a3b8; }
      .bell-badge {
        position: absolute;
        top: -5px;
        right: -5px;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 999px;
        background: #dc2626;
        color: #ffffff;
        font-size: 10px;
        font-weight: 800;
        display: grid;
        place-items: center;
      }
      .notif-popover {
        position: absolute;
        top: 44px;
        right: 0;
        width: 340px;
        max-width: calc(100vw - 24px);
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 14px;
        box-shadow: 0 20px 50px rgba(15, 23, 42, 0.18);
        z-index: 60;
        overflow: hidden;
      }
      .notif-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 14px;
        border-bottom: 1px solid #e2e8f0;
        background: #f8fafc;
      }
      .notif-head strong { font-size: 13.5px; color: #0f172a; }
      .notif-head-actions { display: flex; gap: 8px; align-items: center; }
      .notif-head-actions button {
        background: none;
        border: none;
        color: #2563eb;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
      }
      .notif-list { max-height: 360px; overflow-y: auto; }
      .notif-item {
        padding: 11px 14px;
        border-bottom: 1px solid #f1f5f9;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .notif-item:hover { background: #f8fafc; }
      .notif-item.unread { background: #f0fdf4; }
      .notif-title-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      .notif-title-row strong { font-size: 13px; color: #0f172a; }
      .unread-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; flex-shrink: 0; }
      .notif-item p { margin: 4px 0; font-size: 12.5px; color: #475569; line-height: 1.4; }
      .notif-time { font-size: 11px; color: #94a3b8; }
      .notif-empty { padding: 22px 16px; text-align: center; font-size: 12.5px; color: #64748b; }
      .visit-btn {
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        color: #0f172a;
        text-decoration: none;
        padding: 7px 13px;
        border-radius: 10px;
        font-size: 12.5px;
        font-weight: 600;
      }
      .visit-btn:hover { background: #0f172a; color: #ffffff; border-color: #0f172a; }
      .user-chip { display: flex; align-items: center; gap: 8px; }
      .avatar {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        background: #0f172a;
        color: #ffffff;
        font-size: 11.5px;
        font-weight: 700;
        display: grid;
        place-items: center;
      }
      .user-email { font-size: 13px; color: #475569; }
      .signout-btn {
        background: #ffffff;
        border: 1px solid #cbd5e1;
        color: #0f172a;
        padding: 7px 13px;
        border-radius: 10px;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
        font-family: inherit;
      }
      .signout-btn:hover { background: #f8fafc; }
      .content { padding: 28px; max-width: 1400px; width: 100%; margin: 0 auto; }

      @media (max-width: 900px) {
        .shell { flex-direction: column; }
        .sidebar { width: 100%; padding: 14px; gap: 12px; }
        .nav { flex-direction: row; overflow-x: auto; }
        .store-pill, .nav-label, .sidebar-foot, .user-email, .role-badge { display: none; }
        .topbar { padding: 0 16px; }
        .content { padding: 18px 14px; }
      }
    `,
  ],
})
export class TenantShellComponent implements OnInit, OnDestroy {
  readonly auth = inject(TenantAuthService);
  private readonly api = inject(TenantAdminApiService);
  private readonly realtime = inject(TenantRealtimeService);
  private sub?: Subscription;

  readonly notifOpen = signal(false);
  readonly notifLoading = signal(false);
  readonly unreadCount = signal(0);
  readonly notifications = signal<any[]>([]);

  ngOnInit(): void {
    this.refreshUnreadCount();
    this.sub = this.realtime.events$.subscribe((evt) => {
      if (evt.type !== 'CONNECTED') {
        this.refreshUnreadCount();
        if (this.notifOpen()) this.loadNotifications();
      }
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  refreshUnreadCount(): void {
    this.api.getUnreadNotificationsCount().subscribe({
      next: (res) => this.unreadCount.set(Number(res?.unreadCount || 0)),
      error: () => {},
    });
  }

  toggleNotifications(): void {
    const next = !this.notifOpen();
    this.notifOpen.set(next);
    if (next) {
      this.loadNotifications();
    }
  }

  loadNotifications(): void {
    this.notifLoading.set(true);
    this.api.listNotifications().subscribe({
      next: (list) => {
        this.notifications.set(list || []);
        this.unreadCount.set((list || []).filter((n) => !n.readAt).length);
        this.notifLoading.set(false);
      },
      error: () => this.notifLoading.set(false),
    });
  }

  markOneRead(n: any): void {
    if (n.readAt) return;
    this.api.markNotificationRead(n.id).subscribe({
      next: () => {
        this.notifications.set(
          this.notifications().map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)),
        );
        this.unreadCount.set(Math.max(0, this.unreadCount() - 1));
      },
      error: () => {},
    });
  }

  markAllRead(): void {
    this.api.markAllNotificationsRead().subscribe({
      next: () => {
        const now = new Date().toISOString();
        this.notifications.set(this.notifications().map((x) => ({ ...x, readAt: x.readAt || now })));
        this.unreadCount.set(0);
      },
      error: () => {},
    });
  }

  storeName(): string {
    return this.auth.user()?.memberships?.[0]?.businessName || 'Merchant Workspace';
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

  initials(nameOrEmail: string): string {
    return nameOrEmail
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('');
  }
}
