import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/services/auth.service';

@Component({
  selector: 'pvx-ma-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark">P</div>
          <div>
            <span class="brand-title">PIVEXA</span>
            <span class="brand-sub">Master Control Plane</span>
          </div>
        </div>

        <div class="nav-group">
          <span class="nav-label">PLATFORM</span>
          <nav class="nav">
            <a routerLink="/dashboard" routerLinkActive="active">
              <span class="dot"></span>Dashboard & Analytics
            </a>
            <a routerLink="/tenants" routerLinkActive="active">
              <span class="dot"></span>Tenants & Stores
            </a>
            <a routerLink="/plans" routerLinkActive="active">
              <span class="dot"></span>Subscription Plans
            </a>
            <a routerLink="/billing" routerLinkActive="active">
              <span class="dot"></span>Billing & Revenue
            </a>
            <a routerLink="/audit-logs" routerLinkActive="active">
              <span class="dot"></span>Security & Audit Logs
            </a>
          </nav>
        </div>

        <div class="portal-links">
          <span class="nav-label">ECOSYSTEM PORTALS</span>
          <a href="http://localhost:4201" target="_blank" rel="noopener" class="ext-link">
            <span>Tenant Admin</span>
            <span class="arrow">↗</span>
          </a>
          <a href="http://localhost:4202" target="_blank" rel="noopener" class="ext-link">
            <span>Live Storefront</span>
            <span class="arrow">↗</span>
          </a>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <div class="top-left">
            <span class="env-badge">LIVE SAAS</span>
            <span class="top-title">PIVEXA Technologies — Platform Governance</span>
          </div>
          <div class="top-right">
            @if (auth.user(); as user) {
              <div class="user-chip">
                <span class="avatar">{{ initials(user.fullName || user.email) }}</span>
                <div class="user-meta">
                  <strong>{{ user.fullName || 'Platform Admin' }}</strong>
                  <span>{{ user.email }}</span>
                </div>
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
        width: 264px;
        flex-shrink: 0;
        background: linear-gradient(180deg, #090d16 0%, #111827 100%);
        color: #f8fafc;
        padding: 24px 16px;
        display: flex;
        flex-direction: column;
        gap: 28px;
        border-right: 1px solid rgba(255, 255, 255, 0.06);
      }
      .brand { display: flex; align-items: center; gap: 12px; padding: 0 8px; }
      .brand-mark {
        width: 38px;
        height: 38px;
        border-radius: 11px;
        background: linear-gradient(135deg, #6366f1 0%, #4f46e5 55%, #d97706 100%);
        color: #ffffff;
        font-weight: 800;
        font-size: 18px;
        display: grid;
        place-items: center;
        box-shadow: 0 8px 20px rgba(79, 70, 229, 0.35);
      }
      .brand-title { display: block; font-size: 17px; font-weight: 800; letter-spacing: 0.14em; }
      .brand-sub { display: block; font-size: 11px; color: #94a3b8; margin-top: 2px; }
      .nav-label {
        display: block;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.14em;
        color: #64748b;
        padding: 0 12px;
        margin-bottom: 10px;
      }
      .nav { display: flex; flex-direction: column; gap: 4px; }
      .nav a {
        display: flex;
        align-items: center;
        gap: 10px;
        color: #cbd5e1;
        text-decoration: none;
        padding: 11px 13px;
        border-radius: 11px;
        font-size: 13.5px;
        font-weight: 500;
        transition: background 0.15s ease, color 0.15s ease;
      }
      .nav a .dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #475569;
        transition: background 0.15s ease, transform 0.15s ease;
      }
      .nav a:hover { background: rgba(255, 255, 255, 0.06); color: #ffffff; }
      .nav a.active {
        background: linear-gradient(90deg, rgba(99, 102, 241, 0.25) 0%, rgba(79, 70, 229, 0.1) 100%);
        color: #ffffff;
        font-weight: 600;
        box-shadow: inset 3px 0 0 #818cf8;
      }
      .nav a.active .dot { background: #818cf8; transform: scale(1.25); }
      .portal-links { margin-top: auto; display: flex; flex-direction: column; gap: 6px; padding-top: 16px; border-top: 1px solid rgba(255, 255, 255, 0.08); }
      .ext-link {
        display: flex;
        justify-content: space-between;
        align-items: center;
        color: #cbd5e1;
        text-decoration: none;
        font-size: 13px;
        font-weight: 500;
        padding: 9px 12px;
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.06);
      }
      .ext-link:hover { background: rgba(255, 255, 255, 0.1); color: #ffffff; }
      .arrow { color: #818cf8; font-weight: 700; }

      .main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
      .topbar {
        position: sticky;
        top: 0;
        z-index: 20;
        height: 68px;
        background: rgba(255, 255, 255, 0.92);
        backdrop-filter: blur(12px);
        border-bottom: 1px solid var(--pvx-border);
        padding: 0 28px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
      }
      .top-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
      .env-badge {
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.08em;
        padding: 4px 8px;
        border-radius: 999px;
      }
      .top-title { font-size: 14px; font-weight: 600; color: #334155; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .top-right { display: flex; align-items: center; gap: 14px; }
      .user-chip { display: flex; align-items: center; gap: 10px; }
      .avatar {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        background: #0f172a;
        color: #ffffff;
        font-size: 12px;
        font-weight: 700;
        display: grid;
        place-items: center;
      }
      .user-meta { display: flex; flex-direction: column; line-height: 1.2; }
      .user-meta strong { font-size: 13px; color: #0f172a; }
      .user-meta span { font-size: 11px; color: #64748b; }
      .signout-btn {
        background: #ffffff;
        border: 1px solid #cbd5e1;
        color: #0f172a;
        padding: 8px 14px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        font-family: inherit;
      }
      .signout-btn:hover { background: #f8fafc; border-color: #94a3b8; }
      .content { padding: 28px; max-width: 1400px; width: 100%; margin: 0 auto; }

      @media (max-width: 900px) {
        .shell { flex-direction: column; }
        .sidebar { width: 100%; padding: 16px; gap: 14px; }
        .nav { flex-direction: row; overflow-x: auto; }
        .portal-links, .nav-label, .user-meta { display: none; }
        .topbar { padding: 0 16px; }
        .content { padding: 18px 14px; }
      }
    `,
  ],
})
export class MasterShellComponent {
  readonly auth = inject(AuthService);

  initials(nameOrEmail: string): string {
    return nameOrEmail
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('');
  }
}
