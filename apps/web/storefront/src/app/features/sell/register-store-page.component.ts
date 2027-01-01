import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ApiSuccessResponse, BUSINESS_CATEGORY_GROUPS, CUSTOM_BUSINESS_CATEGORY_VALUE } from '@pivexa/api-contracts';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'pvx-sf-register-store',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <div class="container">
      <div class="split">
        <div class="pitch">
          <span class="eyebrow">PIVEXA MULTI-TENANT SAAS</span>
          <h1>Launch Your Own Branded E-Commerce Store</h1>
          <p>
            Register your business to instantly provision your isolated storefront, admin dashboard,
            14-day Free Trial subscription, inventory control, and customer payment gateway setup.
          </p>
          <ul class="benefits">
            <li>Isolated store database &amp; custom domain support</li>
            <li>Products, variants, inventory &amp; order management</li>
            <li>Direct tenant payment gateways (Razorpay, Cashfree, PhonePe, COD)</li>
            <li>Printable product QR labels &amp; mobile shopping app ready</li>
          </ul>
        </div>

        <div class="form-card">
          @if (created(); as res) {
            <div class="success-box">
              <h2>Your Store Is Live!</h2>
              <p><strong>Business:</strong> {{ res.tenant.businessName }}</p>
              <p><strong>Store Domain:</strong> <code>{{ res.primaryDomain }}</code></p>
              <p><strong>Status:</strong> {{ res.tenant.status }}</p>
              <a [href]="'http://localhost:4202/?store=' + res.primaryDomain" class="btn-submit">Visit Your Live Storefront &rarr;</a>
              <a href="http://localhost:4201/login" class="btn-submit">Open Tenant Admin Dashboard &rarr;</a>
            </div>
          } @else {
            <h2>Register Your Business</h2>
            @if (error()) { <div class="err">{{ error() }}</div> }
            <form [formGroup]="form" (ngSubmit)="submit()" class="grid-form">
              <mat-form-field appearance="outline"><mat-label>Business Name</mat-label><input matInput formControlName="businessName" placeholder="Zara Craft Studio" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Owner Name</mat-label><input matInput formControlName="ownerName" /></mat-form-field>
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
                  <mat-option [value]="otherValue">Other (Custom Category)</mat-option>
                </mat-select>
              </mat-form-field>
              @if (form.controls.businessCategory.value === otherValue) {
                <mat-form-field appearance="outline" class="full">
                  <mat-label>Enter Your Business Category</mat-label>
                  <input matInput formControlName="customBusinessCategory" placeholder="e.g. Florist, Solar, Bakery..." />
                </mat-form-field>
              }
              <mat-form-field appearance="outline" class="full"><mat-label>Business Address</mat-label><input matInput formControlName="addressLine1" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>City</mat-label><input matInput formControlName="city" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>State</mat-label><input matInput formControlName="state" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Country</mat-label><input matInput formControlName="country" /></mat-form-field>
              <label class="legal-consent full">
                <input type="checkbox" formControlName="acceptedTerms" />
                <span>
                  I agree to the PIVEXA
                  <a routerLink="/legal/terms" target="_blank">SaaS Terms of Service</a>,
                  <a routerLink="/legal/privacy" target="_blank">Privacy Policy</a>, and
                  <a routerLink="/legal/refund" target="_blank">Refund &amp; Cancellation Policy</a>.
                </span>
              </label>
              <div class="full">
                <button type="submit" class="btn-submit" [disabled]="submitting() || form.invalid">
                  {{ submitting() ? 'Provisioning Your Store...' : 'Create Store & Start Free Trial' }}
                </button>
              </div>
            </form>
          }
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .container { max-width: 1200px; margin: 0 auto; padding: 40px 24px; }
      .split { display: grid; grid-template-columns: 1fr 1.35fr; gap: 36px; align-items: start; }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pvx-secondary); }
      .pitch h1 { font-family: var(--pvx-font-serif); font-size: 36px; margin: 8px 0 14px; line-height: 1.15; }
      .pitch p { color: #475569; line-height: 1.65; margin: 0 0 20px; }
      .benefits { padding-left: 18px; color: #334155; display: flex; flex-direction: column; gap: 10px; font-size: 14px; }
      .form-card { background: #ffffff; border: 1px solid var(--pvx-border); border-radius: 20px; padding: 28px; box-shadow: 0 16px 40px rgba(15, 23, 42, 0.06); }
      .form-card h2 { font-family: var(--pvx-font-serif); margin: 0 0 18px; font-size: 24px; }
      .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
      .full { grid-column: 1 / -1; }
      .btn-submit {
        display: inline-block;
        width: 100%;
        text-align: center;
        background: var(--pvx-primary);
        color: #ffffff;
        border: none;
        border-radius: 12px;
        padding: 14px 20px;
        font-size: 15px;
        font-weight: 700;
        cursor: pointer;
        text-decoration: none;
      }
      .btn-submit:disabled { opacity: 0.5; cursor: not-allowed; }
      .err { padding: 10px 14px; background: #fee2e2; color: #991b1b; border-radius: 8px; margin-bottom: 14px; font-size: 13px; }
      .legal-consent { display: flex; align-items: flex-start; gap: 9px; font-size: 12.5px; color: #475569; margin: 4px 0 8px; cursor: pointer; line-height: 1.5; }
      .legal-consent a { color: #0f172a; font-weight: 700; text-decoration: underline; }
      .success-box { display: flex; flex-direction: column; gap: 10px; }
      @media (max-width: 860px) { .split { grid-template-columns: 1fr; } }
    `,
  ],
})
export class RegisterStorePageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);

  readonly categoryGroups = BUSINESS_CATEGORY_GROUPS;
  readonly otherValue = CUSTOM_BUSINESS_CATEGORY_VALUE;
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);
  readonly created = signal<any>(null);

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
    this.submitting.set(true);
    this.error.set(null);
    const { customBusinessCategory: _ignored, acceptedTerms: _terms, ...payload } = raw;
    this.http
      .post<ApiSuccessResponse<any>>(`${environment.apiBaseUrl}/tenants/register`, {
        ...payload,
        businessCategory: resolvedCategory,
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.created.set(res.data);
        },
        error: (err) => {
          this.submitting.set(false);
          this.error.set(err?.error?.error?.message || 'Registration failed. Check your details.');
        },
      });
  }
}
