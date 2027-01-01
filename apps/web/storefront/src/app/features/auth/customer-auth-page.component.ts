import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { CustomerAuthService } from '../../core/services/customer-auth.service';

@Component({
  selector: 'pvx-sf-auth',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule],
  template: `
    <div class="auth-wrap">
      <div class="card">
        <span class="eyebrow">CUSTOMER ACCOUNT</span>
        <h1>{{ mode() === 'login' ? 'Welcome Back' : 'Create Your Account' }}</h1>
        <div class="tabs">
          <button type="button" [class.active]="mode() === 'login'" (click)="mode.set('login')">Sign In</button>
          <button type="button" [class.active]="mode() === 'register'" (click)="mode.set('register')">Register</button>
        </div>

        @if (error()) { <div class="err">{{ error() }}</div> }

        @if (mode() === 'login') {
          <form [formGroup]="loginForm" (ngSubmit)="login()" class="form">
            <mat-form-field appearance="outline"><mat-label>Email</mat-label><input matInput type="email" formControlName="email" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Password</mat-label><input matInput type="password" formControlName="password" /></mat-form-field>
            <button type="submit" class="btn-submit" [disabled]="loginForm.invalid">Sign In</button>
          </form>
        } @else {
          <form [formGroup]="registerForm" (ngSubmit)="register()" class="form">
            <mat-form-field appearance="outline"><mat-label>Full Name</mat-label><input matInput formControlName="fullName" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Email</mat-label><input matInput type="email" formControlName="email" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Phone</mat-label><input matInput formControlName="phone" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Password (min 8 chars)</mat-label><input matInput type="password" formControlName="password" /></mat-form-field>
            <button type="submit" class="btn-submit" [disabled]="registerForm.invalid">Create Account</button>
          </form>
        }

        <div class="seller-switch">
          Want to open your own online store? <a routerLink="/register-store">Register as a Tenant Business &rarr;</a>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .auth-wrap { display: flex; justify-content: center; padding: 48px 24px; }
      .card { width: 100%; max-width: 440px; background: #ffffff; border: 1px solid var(--pvx-border); border-radius: 20px; padding: 32px; box-shadow: 0 18px 40px rgba(15, 23, 42, 0.06); }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pvx-accent); }
      h1 { font-family: var(--pvx-font-serif); font-size: 28px; margin: 6px 0 18px; }
      .tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; background: #f1f5f9; padding: 4px; border-radius: 12px; margin-bottom: 20px; }
      .tabs button { border: none; background: transparent; padding: 10px; border-radius: 9px; font-weight: 600; cursor: pointer; color: #475569; }
      .tabs button.active { background: #ffffff; color: var(--pvx-ink); box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08); }
      .form { display: flex; flex-direction: column; gap: 10px; }
      .btn-submit { background: var(--pvx-primary); color: #ffffff; border: none; border-radius: 12px; padding: 14px; font-size: 15px; font-weight: 700; cursor: pointer; }
      .btn-submit:disabled { opacity: 0.5; cursor: not-allowed; }
      .err { padding: 10px 14px; background: #fee2e2; color: #991b1b; border-radius: 8px; margin-bottom: 14px; font-size: 13px; }
      .seller-switch { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--pvx-border); text-align: center; font-size: 13px; color: #64748b; }
      .seller-switch a { color: var(--pvx-secondary); font-weight: 600; text-decoration: none; }
    `,
  ],
})
export class CustomerAuthPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(CustomerAuthService);
  private readonly router = inject(Router);

  readonly mode = signal<'login' | 'register'>('login');
  readonly error = signal<string | null>(null);

  readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  readonly registerForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  login(): void {
    if (this.loginForm.invalid) return;
    const { email, password } = this.loginForm.getRawValue();
    this.auth.login(email, password).subscribe({
      next: () => void this.router.navigate(['/']),
      error: (err) => this.error.set(err?.error?.error?.message || 'Sign in failed.'),
    });
  }

  register(): void {
    if (this.registerForm.invalid) return;
    this.auth.register(this.registerForm.getRawValue()).subscribe({
      next: () => void this.router.navigate(['/']),
      error: (err) => this.error.set(err?.error?.error?.message || 'Registration failed.'),
    });
  }
}
