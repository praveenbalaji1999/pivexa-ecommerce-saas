import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TenantAuthService } from '../../core/services/tenant-auth.service';

@Component({
  selector: 'pvx-ta-login',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatProgressSpinnerModule],
  template: `
    <div class="split">
      <section class="showcase">
        <div class="brand-row">
          <div class="mark">P</div>
          <div>
            <span class="logo">PIVEXA</span>
            <span class="sub">MERCHANT STUDIO</span>
          </div>
        </div>

        <div class="hero-copy">
          <span class="pill">YOUR INDEPENDENT COMMERCE ENGINE</span>
          <h1>Manage products, inventory, orders & growth in one workspace.</h1>
          <p>
            Run your own branded storefront, connect your direct payment gateway, generate printable QR product labels,
            and launch AI clothing previews with zero marketplace commissions.
          </p>
        </div>

        <div class="stats">
          <div class="stat"><strong>100%</strong><span>Isolated Store Data</span></div>
          <div class="stat"><strong>Direct</strong><span>Merchant Payouts</span></div>
          <div class="stat"><strong>Web + App</strong><span>Unified Store API</span></div>
        </div>
      </section>

      <section class="form-side">
        <div class="card">
          <span class="eyebrow">STORE OWNER & STAFF</span>
          @if (mode() === 'login') {
            <h1>Merchant Sign In</h1>
            <p class="sub-text">Access your independent store administration dashboard.</p>

            @if (notice()) { <div class="ok-box">{{ notice() }}</div> }

            <form [formGroup]="form" (ngSubmit)="submit()" class="form">
              <mat-form-field appearance="outline">
                <mat-label>Merchant Email</mat-label>
                <input matInput type="email" formControlName="email" placeholder="owner@demo.pivexa.local" />
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Password</mat-label>
                <input matInput type="password" formControlName="password" />
              </mat-form-field>

              <div class="forgot-row">
                <button type="button" class="link-btn" (click)="switchMode('forgot')">Forgot password?</button>
              </div>

              @if (error()) {
                <div class="error">{{ error() }}</div>
              }

              <button type="submit" class="submit-btn" [disabled]="loading() || form.invalid">
                @if (loading()) {
                  <mat-spinner diameter="20" />
                } @else {
                  Sign In to Store Dashboard →
                }
              </button>
            </form>
          } @else if (mode() === 'forgot') {
            <h1>Reset Merchant Password</h1>
            <p class="sub-text">Enter your registered store owner or staff email to generate a reset token.</p>

            <form [formGroup]="forgotForm" (ngSubmit)="requestReset()" class="form">
              <mat-form-field appearance="outline">
                <mat-label>Merchant Email</mat-label>
                <input matInput type="email" formControlName="email" placeholder="owner@yourstore.com" />
              </mat-form-field>

              @if (error()) { <div class="error">{{ error() }}</div> }
              @if (notice()) { <div class="ok-box">{{ notice() }}</div> }

              <button type="submit" class="submit-btn" [disabled]="loading() || forgotForm.invalid">
                @if (loading()) { <mat-spinner diameter="20" /> } @else { Request Password Reset → }
              </button>

              <div class="forgot-row">
                <button type="button" class="link-btn" (click)="switchMode('reset')">Already have a token?</button>
                <button type="button" class="link-btn" (click)="switchMode('login')">← Back to Sign In</button>
              </div>
            </form>
          } @else {
            <h1>Choose New Password</h1>
            <p class="sub-text">Enter your reset token and set a strong new password (minimum 8 characters).</p>

            <form [formGroup]="resetForm" (ngSubmit)="confirmReset()" class="form">
              <mat-form-field appearance="outline">
                <mat-label>Reset Token</mat-label>
                <input matInput formControlName="token" placeholder="Paste reset token" />
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>New Password (min 8 chars)</mat-label>
                <input matInput type="password" formControlName="newPassword" />
              </mat-form-field>

              @if (error()) { <div class="error">{{ error() }}</div> }
              @if (notice()) { <div class="ok-box">{{ notice() }}</div> }

              <button type="submit" class="submit-btn" [disabled]="loading() || resetForm.invalid">
                @if (loading()) { <mat-spinner diameter="20" /> } @else { Reset Password → }
              </button>

              <div class="forgot-row">
                <button type="button" class="link-btn" (click)="switchMode('login')">← Back to Sign In</button>
              </div>
            </form>
          }

          <div class="divider"><span>OR</span></div>
          <a routerLink="/register" class="register-cta">Launch a New Branded Store (Free Trial)</a>

          <p class="footer-link">
            Preview shopper view: <a href="http://localhost:4202" target="_blank" rel="noopener">Open Demo Storefront ↗</a>
          </p>
        </div>
      </section>
    </div>
  `,
  styles: [
    `
      .split { min-height: 100vh; display: grid; grid-template-columns: 1.12fr 1fr; background: #ffffff; }
      .showcase {
        background: radial-gradient(circle at 18% 18%, rgba(16, 185, 129, 0.25), transparent 45%),
          radial-gradient(circle at 85% 85%, rgba(180, 83, 9, 0.22), transparent 48%),
          linear-gradient(155deg, #0c121e 0%, #111827 100%);
        color: #f8fafc;
        padding: 48px 54px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
      }
      .brand-row { display: flex; align-items: center; gap: 13px; }
      .mark {
        width: 42px;
        height: 42px;
        border-radius: 12px;
        background: linear-gradient(135deg, #10b981 0%, #059669 60%, #b45309 100%);
        display: grid;
        place-items: center;
        font-weight: 800;
        font-size: 19px;
      }
      .logo { display: block; font-size: 19px; font-weight: 800; letter-spacing: 0.16em; }
      .sub { display: block; font-size: 10px; letter-spacing: 0.22em; color: #94a3b8; }
      .hero-copy { max-width: 520px; margin: 36px 0; }
      .pill {
        display: inline-block;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.14em;
        color: #6ee7b7;
        background: rgba(16, 185, 129, 0.14);
        border: 1px solid rgba(110, 231, 183, 0.25);
        padding: 6px 12px;
        border-radius: 999px;
        margin-bottom: 18px;
      }
      .hero-copy h1 { font-size: clamp(28px, 3.2vw, 39px); line-height: 1.15; margin: 0 0 16px; font-weight: 800; }
      .hero-copy p { color: #cbd5e1; font-size: 15px; line-height: 1.65; margin: 0; }
      .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
      .stat { background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 14px; padding: 16px; }
      .stat strong { display: block; font-size: 18px; font-weight: 800; color: #ffffff; margin-bottom: 4px; }
      .stat span { font-size: 12px; color: #94a3b8; }

      .form-side { display: flex; align-items: center; justify-content: center; padding: 36px 24px; background: #f6f7f9; }
      .card {
        width: 100%;
        max-width: 430px;
        background: #ffffff;
        border: 1px solid var(--pvx-border);
        border-radius: 20px;
        padding: 36px;
        box-shadow: 0 20px 50px rgba(15, 23, 42, 0.06);
      }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pvx-accent); }
      .card h1 { margin: 6px 0 6px; font-size: 26px; font-weight: 800; }
      .sub-text { margin: 0 0 22px; font-size: 14px; color: #64748b; }
      .form { display: flex; flex-direction: column; gap: 10px; }
      .error { padding: 11px 14px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 13px; }
      .ok-box { padding: 11px 14px; border-radius: 10px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-size: 13px; margin-bottom: 10px; }
      .forgot-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
      .link-btn { background: none; border: none; color: #047857; font-size: 12.5px; font-weight: 700; cursor: pointer; padding: 0; font-family: inherit; }
      .link-btn:hover { text-decoration: underline; }
      .submit-btn {
        height: 48px;
        border: none;
        border-radius: 12px;
        background: #0f172a;
        color: #ffffff;
        font-size: 14.5px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .submit-btn:hover:not(:disabled) { background: #1e293b; }
      .submit-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .divider { text-align: center; margin: 18px 0; position: relative; font-size: 11px; color: #94a3b8; font-weight: 700; }
      .divider::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: 1px; background: #e2e8f0; }
      .divider span { background: #ffffff; padding: 0 10px; position: relative; }
      .register-cta {
        display: block;
        text-align: center;
        text-decoration: none;
        padding: 12px 16px;
        border-radius: 12px;
        border: 1px solid #059669;
        color: #047857;
        background: #ecfdf5;
        font-weight: 700;
        font-size: 13.5px;
      }
      .register-cta:hover { background: #d1fae5; }
      .footer-link { margin: 18px 0 0; font-size: 12.5px; color: #64748b; text-align: center; }
      .footer-link a { color: #0f172a; font-weight: 600; text-decoration: none; }

      @media (max-width: 960px) {
        .split { grid-template-columns: 1fr; }
        .showcase { padding: 32px 24px; }
      }
    `,
  ],
})
export class TenantLoginPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(TenantAuthService);
  private readonly router = inject(Router);

  readonly mode = signal<'login' | 'forgot' | 'reset'>('login');
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  readonly forgotForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  readonly resetForm = this.fb.nonNullable.group({
    token: ['', [Validators.required, Validators.minLength(8)]],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
  });

  switchMode(next: 'login' | 'forgot' | 'reset'): void {
    this.error.set(null);
    this.notice.set(null);
    if (next === 'forgot' && this.form.controls.email.value) {
      this.forgotForm.controls.email.setValue(this.form.controls.email.value);
    }
    this.mode.set(next);
  }

  requestReset(): void {
    if (this.forgotForm.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.auth.forgotPassword(this.forgotForm.getRawValue().email).subscribe({
      next: (res) => {
        this.loading.set(false);
        if (res.devResetToken) {
          this.resetForm.controls.token.setValue(res.devResetToken);
          this.mode.set('reset');
          this.notice.set('Dev mode: reset token auto-filled below. Set your new password.');
        } else {
          this.notice.set(res.message || 'If an account with that email exists, reset instructions were sent.');
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.error?.message || 'Unable to request password reset.');
      },
    });
  }

  confirmReset(): void {
    if (this.resetForm.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    const { token, newPassword } = this.resetForm.getRawValue();
    this.auth.resetPassword(token.trim(), newPassword).subscribe({
      next: () => {
        this.loading.set(false);
        this.resetForm.reset();
        this.mode.set('login');
        this.notice.set('Password reset complete! You can now sign in with your new password.');
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.error?.message || 'Reset token is invalid or expired.');
      },
    });
  }

  submit(): void {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.error?.message || 'Sign in failed.');
      },
    });
  }
}
