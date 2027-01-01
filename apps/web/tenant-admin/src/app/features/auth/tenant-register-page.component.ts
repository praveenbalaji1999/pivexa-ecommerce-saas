import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { BUSINESS_CATEGORY_GROUPS, CUSTOM_BUSINESS_CATEGORY_VALUE } from '@pivexa/api-contracts';
import { TenantAuthService } from '../../core/services/tenant-auth.service';

@Component({
  selector: 'pvx-ta-register',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <div class="auth-page">
      <div class="shell-card">
        <aside class="aside">
          <div class="brand-row">
            <div class="mark">P</div>
            <div>
              <strong>PIVEXA</strong>
              <span>SAAS STORE PROVISIONING</span>
            </div>
          </div>
          <h2>Start selling online in under 60 seconds.</h2>
          <p>Register your business to automatically create your isolated storefront, admin workspace, and free trial subscription.</p>
          <ul class="checklist">
            <li>Dedicated store subdomain & custom branding</li>
            <li>Inventory tracking & oversell prevention</li>
            <li>Direct merchant Razorpay / Cashfree / COD setup</li>
            <li>QR product labels & AI visualiser included</li>
          </ul>
        </aside>

        <section class="form-panel">
          <span class="eyebrow">NEW MERCHANT ONBOARDING</span>
          <h1>Launch Your PIVEXA Store</h1>
          <p class="sub">Fill in your business details below to activate your store dashboard.</p>

          <form [formGroup]="form" (ngSubmit)="submit()" class="grid-form">
            <mat-form-field appearance="outline"><mat-label>Business Name</mat-label><input matInput formControlName="businessName" placeholder="e.g. Aarohi Silks" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Owner Full Name</mat-label><input matInput formControlName="ownerName" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Business Email</mat-label><input matInput type="email" formControlName="email" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Phone Number</mat-label><input matInput formControlName="phone" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Password (min 8 chars)</mat-label><input matInput type="password" formControlName="password" /></mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Business Category</mat-label>
              <mat-select formControlName="businessCategory">
                @for (grp of categoryGroups; track grp.group) {
                  <mat-optgroup [label]="grp.group">
                    @for (opt of grp.options; track opt) {
                      <mat-option [value]="opt">{{ opt }}</mat-option>
                    }
                  </mat-optgroup>
                }
                <mat-option [value]="otherValue">Other (Custom Business Category)</mat-option>
              </mat-select>
            </mat-form-field>
            @if (form.controls.businessCategory.value === otherValue) {
              <mat-form-field appearance="outline" class="full">
                <mat-label>Enter Your Business Category</mat-label>
                <input matInput formControlName="customBusinessCategory" placeholder="e.g. Solar Panels, Florist, Tailoring..." />
              </mat-form-field>
            }
            <mat-form-field appearance="outline" class="full"><mat-label>Business Address</mat-label><input matInput formControlName="addressLine1" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>City</mat-label><input matInput formControlName="city" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>State</mat-label><input matInput formControlName="state" /></mat-form-field>
            <mat-form-field appearance="outline" class="full"><mat-label>Country</mat-label><input matInput formControlName="country" /></mat-form-field>

            <label class="legal-consent full">
              <input type="checkbox" formControlName="acceptedTerms" />
              <span>
                I agree to the PIVEXA
                <a routerLink="/legal/terms" target="_blank">SaaS Terms of Service</a>,
                <a routerLink="/legal/privacy" target="_blank">Privacy Policy</a>, and
                <a routerLink="/legal/refund" target="_blank">Refund &amp; Cancellation Policy</a>.
              </span>
            </label>

            @if (error()) {
              <div class="error full">{{ error() }}</div>
            }

            <div class="full">
              <button type="submit" class="submit-btn" [disabled]="loading() || form.invalid">
                {{ loading() ? 'Provisioning Your Store...' : 'Register Business & Start Free Trial →' }}
              </button>
            </div>
          </form>

          <p class="footer-link">Already have a merchant account? <a routerLink="/login">Sign in here</a></p>
        </section>
      </div>
    </div>
  `,
  styles: [
    `
      .auth-page {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 32px 20px;
        background: radial-gradient(circle at top left, #1e293b, #090d16);
      }
      .shell-card {
        width: 100%;
        max-width: 1080px;
        display: grid;
        grid-template-columns: 360px 1fr;
        background: #ffffff;
        border-radius: 22px;
        overflow: hidden;
        box-shadow: 0 28px 70px rgba(0, 0, 0, 0.35);
      }
      .aside {
        background: linear-gradient(160deg, #0c121e 0%, #064e3b 100%);
        color: #f8fafc;
        padding: 38px 30px;
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .brand-row { display: flex; align-items: center; gap: 11px; }
      .mark {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        background: linear-gradient(135deg, #10b981, #b45309);
        display: grid;
        place-items: center;
        font-weight: 800;
      }
      .brand-row strong { display: block; font-size: 17px; letter-spacing: 0.14em; }
      .brand-row span { display: block; font-size: 10px; letter-spacing: 0.16em; color: #a7f3d0; }
      .aside h2 { margin: 12px 0 0; font-size: 25px; line-height: 1.25; font-weight: 800; }
      .aside p { margin: 0; font-size: 13.5px; line-height: 1.6; color: #cbd5e1; }
      .checklist { list-style: none; padding: 0; margin: 10px 0 0; display: flex; flex-direction: column; gap: 12px; font-size: 13px; color: #ecfdf5; }
      .checklist li::before { content: '✓ '; color: #34d399; font-weight: 800; margin-right: 4px; }

      .form-panel { padding: 36px 38px; }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: #059669; }
      .form-panel h1 { margin: 4px 0 4px; font-size: 25px; font-weight: 800; }
      .sub { margin: 0 0 22px; font-size: 13.5px; color: #64748b; }
      .grid-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 14px; }
      .full { grid-column: 1 / -1; }
      .error { padding: 11px 14px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 13px; margin-bottom: 10px; }
      .legal-consent { display: flex; align-items: flex-start; gap: 9px; font-size: 12.5px; color: #475569; margin: 2px 0 12px; cursor: pointer; line-height: 1.5; }
      .legal-consent a { color: #0f172a; font-weight: 700; text-decoration: underline; }
      .submit-btn {
        width: 100%;
        height: 48px;
        border: none;
        border-radius: 12px;
        background: #0f172a;
        color: #ffffff;
        font-size: 14.5px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
      }
      .submit-btn:hover:not(:disabled) { background: #1e293b; }
      .submit-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .footer-link { margin: 18px 0 0; font-size: 13px; color: #64748b; text-align: center; }
      .footer-link a { color: #0f172a; font-weight: 700; text-decoration: none; }

      @media (max-width: 860px) {
        .shell-card { grid-template-columns: 1fr; }
        .grid-form { grid-template-columns: 1fr; }
        .form-panel { padding: 26px 20px; }
      }
    `,
  ],
})
export class TenantRegisterPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(TenantAuthService);
  private readonly router = inject(Router);

  readonly categoryGroups = BUSINESS_CATEGORY_GROUPS;
  readonly otherValue = CUSTOM_BUSINESS_CATEGORY_VALUE;
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = this.fb.nonNullable.group({
    businessName: ['', [Validators.required, Validators.minLength(2)]],
    ownerName: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.minLength(7)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    businessCategory: ['Clothing & Apparel Boutique', Validators.required],
    customBusinessCategory: [''],
    addressLine1: ['', Validators.required],
    city: ['', Validators.required],
    state: ['', Validators.required],
    country: ['India', Validators.required],
    acceptedTerms: [false, Validators.requiredTrue],
  });

  submit(): void {
    if (this.form.invalid) return;
    const raw = this.form.getRawValue();
    const resolvedCategory =
      raw.businessCategory === this.otherValue
        ? raw.customBusinessCategory.trim()
        : raw.businessCategory;
    if (!resolvedCategory || resolvedCategory.length < 2) {
      this.error.set('Please enter your business category.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    const { customBusinessCategory: _ignored, acceptedTerms: _terms, ...payload } = raw;
    this.auth.registerTenant({ ...payload, businessCategory: resolvedCategory }).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.error?.message || 'Registration failed.');
      },
    });
  }
}
