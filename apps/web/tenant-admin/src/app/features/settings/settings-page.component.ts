import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';

@Component({
  selector: 'pvx-ta-settings',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, MatCardModule, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <div class="head"><h1>Store Settings, Customer Payments & Subscription</h1><p>Configure branding, tenant-owned customer payment gateways (encrypted at rest), and review plan limits.</p></div>
    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }

    <mat-card class="panel">
      <h2>Store Identity & SEO</h2>
      <form [formGroup]="storeForm" (ngSubmit)="saveSettings()" class="grid-form">
        <mat-form-field appearance="outline"><mat-label>Store Name</mat-label><input matInput formControlName="storeName" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Tagline</mat-label><input matInput formControlName="tagline" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Currency</mat-label><input matInput formControlName="currency" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Default Tax Rate (%)</mat-label><input matInput type="number" formControlName="defaultTaxRate" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Primary Color</mat-label><input matInput formControlName="primaryColor" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>SEO Title</mat-label><input matInput formControlName="seoTitle" /></mat-form-field>
        <div class="full"><button mat-flat-button color="primary" type="submit">Save Store Settings</button></div>
      </form>
    </mat-card>

    <mat-card class="panel">
      <h2>Tenant Customer Payment Gateway (Direct Merchant Account)</h2>
      <p class="hint">Customer payments go directly to your configured merchant account, strictly separated from PIVEXA SaaS billing. Secret keys are encrypted with AES-256-GCM and never displayed again.</p>
      <form [formGroup]="payForm" (ngSubmit)="saveGateway()" class="grid-form">
        <mat-form-field appearance="outline">
          <mat-label>Provider</mat-label>
          <mat-select formControlName="provider">
            <mat-option value="COD">Cash on Delivery (COD)</mat-option>
            <mat-option value="RAZORPAY">Razorpay (Tenant Account)</mat-option>
            <mat-option value="CASHFREE">Cashfree (Tenant Account)</mat-option>
            <mat-option value="PHONEPE">PhonePe (Tenant Account)</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Public Key / Merchant ID</mat-label><input matInput formControlName="publicKey" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Secret Key (encrypted at rest)</mat-label><input matInput type="password" formControlName="secretKey" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Webhook Secret (encrypted at rest)</mat-label><input matInput type="password" formControlName="webhookSecret" /></mat-form-field>
        <div class="full checks">
          <mat-checkbox formControlName="isEnabled">Enabled</mat-checkbox>
          <mat-checkbox formControlName="isTestMode">Test / Sandbox Mode</mat-checkbox>
        </div>
        <div class="full"><button mat-flat-button color="primary" type="submit">Save Payment Provider</button></div>
      </form>
    </mat-card>

    @if (subscription(); as sub) {
      <mat-card class="panel">
        <h2>Subscription & Plan Usage</h2>
        <p>Plan: <strong>{{ sub.subscription?.plan?.name || 'None' }}</strong> · Status: <strong>{{ sub.subscription?.status || 'NONE' }}</strong> · Period ends: {{ sub.subscription?.currentPeriodEnd | date: 'mediumDate' }}</p>
        <p class="hint">Usage: {{ sub.usage?.productsCount }}/{{ sub.subscription?.plan?.maxProducts }} products · {{ sub.usage?.staffCount }}/{{ sub.subscription?.plan?.maxStaff }} staff · {{ sub.usage?.ordersThisMonth }}/{{ sub.subscription?.plan?.maxOrdersPerMonth }} monthly orders</p>
      </mat-card>
    }
  `,
  styles: [
    `
      .head { margin-bottom: 16px; }
      .head h1 { margin: 0 0 4px; font-size: 24px; }
      .head p { margin: 0; color: #475569; font-size: 14px; }
      .banner { padding: 10px 14px; border-radius: 8px; margin-bottom: 12px; font-size: 13px; }
      .banner.ok { background: #dcfce7; color: #166534; }
      .banner.err { background: #fee2e2; color: #991b1b; }
      .panel { padding: 20px; margin-bottom: 16px; }
      .panel h2 { margin: 0 0 8px; font-size: 16px; }
      .hint { font-size: 13px; color: #64748b; margin: 0 0 12px; }
      .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
      .full { grid-column: 1 / -1; }
      .checks { display: flex; gap: 16px; }
    `,
  ],
})
export class SettingsPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly fb = inject(FormBuilder);

  readonly subscription = signal<any>(null);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly storeForm = this.fb.nonNullable.group({
    storeName: ['', Validators.required],
    tagline: [''],
    currency: ['INR'],
    defaultTaxRate: [0],
    primaryColor: ['#0F172A'],
    seoTitle: [''],
  });

  readonly payForm = this.fb.nonNullable.group({
    provider: ['COD', Validators.required],
    publicKey: [''],
    secretKey: [''],
    webhookSecret: [''],
    isEnabled: [true],
    isTestMode: [true],
  });

  ngOnInit(): void {
    this.api.getStoreSettings().subscribe({
      next: (s) => {
        if (s) this.storeForm.patchValue(s);
      },
      error: () => {},
    });
    this.api.getCurrentSubscription().subscribe({
      next: (s) => this.subscription.set(s),
      error: () => {},
    });
  }

  saveSettings(): void {
    this.api.updateStoreSettings(this.storeForm.getRawValue()).subscribe({
      next: () => this.feedback.set('Store settings saved.'),
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to save settings.'),
    });
  }

  saveGateway(): void {
    const v = this.payForm.getRawValue();
    this.api
      .upsertPaymentProvider(v.provider, {
        isEnabled: v.isEnabled,
        isTestMode: v.isTestMode,
        publicKey: v.publicKey || undefined,
        secretKey: v.secretKey || undefined,
        webhookSecret: v.webhookSecret || undefined,
      })
      .subscribe({
        next: () => {
          this.payForm.patchValue({ secretKey: '', webhookSecret: '' });
          this.feedback.set(`${v.provider} payment configuration saved securely.`);
        },
        error: (err) => this.error.set(err?.error?.error?.message || 'Failed to save payment gateway.'),
      });
  }
}
