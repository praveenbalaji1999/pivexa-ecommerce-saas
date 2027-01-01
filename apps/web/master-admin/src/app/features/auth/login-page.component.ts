import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'pvx-ma-login',
  standalone: true,
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatProgressSpinnerModule],
  template: `
    <div class="split">
      <section class="showcase">
        <div class="brand-row">
          <div class="mark">P</div>
          <div>
            <span class="logo">PIVEXA</span>
            <span class="sub">TECHNOLOGIES</span>
          </div>
        </div>

        <div class="hero-copy">
          <span class="pill">MULTI-TENANT SAAS CONTROL PLANE</span>
          <h1>Operate every merchant storefront from one secure platform.</h1>
          <p>
            Manage dynamic subscription tiers, recurring billing, tenant isolation, PostgreSQL RLS enforcement,
            and platform-wide revenue analytics in real time.
          </p>
        </div>

        <div class="pillars">
          <div class="pillar">
            <strong>Tenant Isolation</strong>
            <span>Row-Level Security & verified domain resolution across every store.</span>
          </div>
          <div class="pillar">
            <strong>Configurable Plans</strong>
            <span>Real-time quota enforcement for products, staff, storage, and AI tools.</span>
          </div>
          <div class="pillar">
            <strong>Split Billing Architecture</strong>
            <span>PIVEXA SaaS subscriptions cleanly separated from merchant sales.</span>
          </div>
        </div>
      </section>

      <section class="form-side">
        <div class="login-box">
          <span class="eyebrow">PLATFORM ADMINISTRATOR</span>
          @if (mode() === 'login') {
            <h2>Sign in to Master Admin</h2>
            <p class="lead">Enter your PIVEXA super-admin credentials to access the control plane.</p>

            @if (notice()) {
              <div class="ok-banner">{{ notice() }}</div>
            }

            <form [formGroup]="form" (ngSubmit)="submit()" class="form">
              <mat-form-field appearance="outline">
                <mat-label>Admin Email</mat-label>
                <input matInput type="email" formControlName="email" placeholder="admin@pivexa.local" />
                @if (form.controls.email.touched && form.controls.email.invalid) {
                  <mat-error>Enter a valid email address.</mat-error>
                }
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Password</mat-label>
                <input matInput type="password" formControlName="password" />
                @if (form.controls.password.touched && form.controls.password.invalid) {
                  <mat-error>Password must be at least 8 characters.</mat-error>
                }
              </mat-form-field>

              <div class="forgot-row">
                <button type="button" class="link-btn" (click)="switchMode('forgot')">Forgot password?</button>
              </div>

              @if (error()) {
                <div class="error-banner">{{ error() }}</div>
              }

              <button type="submit" [disabled]="loading() || form.invalid" class="submit-btn">
                @if (loading()) {
                  <mat-spinner diameter="20" />
                } @else {
                  Sign In to Master Admin →
                }
              </button>
            </form>
          } @else if (mode() === 'forgot') {
            <h2>Reset Admin Password</h2>
            <p class="lead">Enter your admin email to generate a secure password reset token.</p>

            <form [formGroup]="forgotForm" (ngSubmit)="requestReset()" class="form">
              <mat-form-field appearance="outline">
                <mat-label>Admin Email</mat-label>
                <input matInput type="email" formControlName="email" placeholder="admin@pivexa.local" />
              </mat-form-field>

              @if (error()) { <div class="error-banner">{{ error() }}</div> }
              @if (notice()) { <div class="ok-banner">{{ notice() }}</div> }

              <button type="submit" [disabled]="loading() || forgotForm.invalid" class="submit-btn">
                @if (loading()) { <mat-spinner diameter="20" /> } @else { Send Reset Instructions → }
              </button>

              <div class="forgot-row">
                <button type="button" class="link-btn" (click)="switchMode('reset')">Already have a reset token?</button>
                <button type="button" class="link-btn" (click)="switchMode('login')">← Back to Sign In</button>
              </div>
            </form>
          } @else {
            <h2>Set New Password</h2>
            <p class="lead">Paste your reset token and choose a strong new password (minimum 8 characters).</p>

            <form [formGroup]="resetForm" (ngSubmit)="confirmReset()" class="form">
              <mat-form-field appearance="outline">
                <mat-label>Reset Token</mat-label>
                <input matInput formControlName="token" placeholder="Paste reset token" />
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>New Password (min 8 chars)</mat-label>
                <input matInput type="password" formControlName="newPassword" />
              </mat-form-field>

              @if (error()) { <div class="error-banner">{{ error() }}</div> }
              @if (notice()) { <div class="ok-banner">{{ notice() }}</div> }

              <button type="submit" [disabled]="loading() || resetForm.invalid" class="submit-btn">
                @if (loading()) { <mat-spinner diameter="20" /> } @else { Update Password → }
              </button>

              <div class="forgot-row">
                <button type="button" class="link-btn" (click)="switchMode('login')">← Back to Sign In</button>
              </div>
            </form>
          }

          <div class="portal-footer">
            <span>Looking for a merchant store?</span>
            <a href="http://localhost:4201">Tenant Admin</a> ·
            <a href="http://localhost:4202">Demo Storefront</a>
          </div>
        </div>
      </section>
    </div>
  `,
  styles: [
    `
      .split { min-height: 100vh; display: grid; grid-template-columns: 1.15fr 1fr; background: #ffffff; }
      .showcase {
        background: radial-gradient(circle at 15% 20%, rgba(99, 102, 241, 0.28), transparent 45%),
          radial-gradient(circle at 85% 85%, rgba(217, 119, 6, 0.2), transparent 45%),
          linear-gradient(155deg, #090d16 0%, #111827 100%);
        color: #f8fafc;
        padding: 48px 56px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
      }
      .brand-row { display: flex; align-items: center; gap: 14px; }
      .mark {
        width: 44px;
        height: 44px;
        border-radius: 12px;
        background: linear-gradient(135deg, #6366f1 0%, #4f46e5 55%, #d97706 100%);
        display: grid;
        place-items: center;
        font-weight: 800;
        font-size: 20px;
      }
      .logo { display: block; font-size: 20px; font-weight: 800; letter-spacing: 0.16em; }
      .sub { display: block; font-size: 10px; letter-spacing: 0.24em; color: #94a3b8; }
      .hero-copy { max-width: 520px; margin: 36px 0; }
      .pill {
        display: inline-block;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.14em;
        color: #a5b4fc;
        background: rgba(99, 102, 241, 0.16);
        border: 1px solid rgba(165, 180, 252, 0.25);
        padding: 6px 12px;
        border-radius: 999px;
        margin-bottom: 18px;
      }
      .hero-copy h1 { font-size: clamp(28px, 3.2vw, 40px); line-height: 1.15; margin: 0 0 16px; font-weight: 800; }
      .hero-copy p { color: #cbd5e1; font-size: 15px; line-height: 1.65; margin: 0; }
      .pillars { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
      .pillar {
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 14px;
        padding: 16px;
      }
      .pillar strong { display: block; font-size: 13px; color: #ffffff; margin-bottom: 6px; }
      .pillar span { font-size: 12px; color: #94a3b8; line-height: 1.45; }

      .form-side { display: flex; align-items: center; justify-content: center; padding: 40px 28px; background: #f8fafc; }
      .login-box {
        width: 100%;
        max-width: 430px;
        background: #ffffff;
        border: 1px solid var(--pvx-border);
        border-radius: 20px;
        padding: 36px;
        box-shadow: 0 20px 50px rgba(15, 23, 42, 0.06);
      }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pvx-accent); }
      .login-box h2 { margin: 6px 0 6px; font-size: 26px; font-weight: 800; }
      .lead { margin: 0 0 24px; color: #64748b; font-size: 14px; }
      .form { display: flex; flex-direction: column; gap: 10px; }
      .error-banner {
        padding: 11px 14px;
        border-radius: 10px;
        background: #fef2f2;
        border: 1px solid #fecaca;
        color: #991b1b;
        font-size: 13px;
      }
      .ok-banner {
        padding: 11px 14px;
        border-radius: 10px;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        color: #065f46;
        font-size: 13px;
        margin-bottom: 10px;
      }
      .forgot-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 2px; }
      .link-btn { background: none; border: none; color: #4f46e5; font-size: 12.5px; font-weight: 700; cursor: pointer; padding: 0; font-family: inherit; }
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
        margin-top: 6px;
      }
      .submit-btn:hover:not(:disabled) { background: #1e293b; }
      .submit-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .portal-footer { margin-top: 22px; text-align: center; font-size: 12.5px; color: #64748b; }
      .portal-footer a { color: #0f172a; font-weight: 600; text-decoration: none; margin: 0 4px; }
      .portal-footer a:hover { text-decoration: underline; }

      @media (max-width: 960px) {
        .split { grid-template-columns: 1fr; }
        .showcase { padding: 32px 24px; }
        .pillars { grid-template-columns: 1fr; }
      }
    `,
  ],
})
export class LoginPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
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
          this.notice.set('Dev mode: reset token auto-filled below. Enter your new password.');
        } else {
          this.notice.set(res.message || 'If that email exists, password reset instructions were issued.');
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.error?.message || 'Unable to process reset request.');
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
        this.notice.set('Password updated successfully! Sign in with your new password.');
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.error?.message || 'Invalid or expired reset token.');
      },
    });
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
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
        this.error.set(
          err?.error?.error?.message ||
            err?.message ||
            'Sign in failed. Verify credentials and ensure the API server is running.',
        );
      },
    });
  }
}
