import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { StorefrontApiService } from '../../core/services/storefront-api.service';

@Component({
  selector: 'pvx-sf-checkout',
  standalone: true,
  imports: [CurrencyPipe, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <div class="container">
      <span class="eyebrow">SECURE CHECKOUT</span>
      <h1>Shipping &amp; Payment</h1>
      @if (error()) { <div class="err">{{ error() }}</div> }

      <div class="grid">
        <div class="panel">
          <h2>Delivery Details</h2>
          <form [formGroup]="form" (ngSubmit)="placeOrder()" class="form-grid">
            <mat-form-field appearance="outline"><mat-label>Recipient Name</mat-label><input matInput formControlName="recipientName" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Phone</mat-label><input matInput formControlName="phone" /></mat-form-field>
            <mat-form-field appearance="outline" class="full"><mat-label>Street Address</mat-label><input matInput formControlName="line1" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>City</mat-label><input matInput formControlName="city" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>State</mat-label><input matInput formControlName="state" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Postal Code</mat-label><input matInput formControlName="postalCode" /></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Country</mat-label><input matInput formControlName="country" /></mat-form-field>
            <mat-form-field appearance="outline" class="full">
              <mat-label>Payment Method</mat-label>
              <mat-select formControlName="paymentProvider">
                @for (m of paymentMethods(); track m.provider) {
                  <mat-option [value]="m.provider">{{ m.provider === 'COD' ? 'Cash on Delivery (COD)' : m.provider }}</mat-option>
                }
                @if (paymentMethods().length === 0) {
                  <mat-option value="COD">Cash on Delivery (COD)</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <div class="full">
              <button type="submit" class="btn-pay" [disabled]="submitting() || form.invalid">
                {{ submitting() ? 'Confirming Order...' : 'Place Order Securely' }}
              </button>
            </div>
          </form>
        </div>

        @if (cart(); as c) {
          <aside class="panel">
            <h2>Order Summary</h2>
            @for (item of c.items || []; track item.id) {
              <div class="item-row">
                <span>{{ item.product?.name }} &times; {{ item.quantity }}</span>
                <strong>{{ (item.unitPriceSnapshot * item.quantity) | currency: c.currency : 'symbol' : '1.0-0' }}</strong>
              </div>
            }
            <div class="divider"></div>
            <div class="item-row"><span>Subtotal</span><span>{{ c.subtotal | currency: c.currency : 'symbol' : '1.0-2' }}</span></div>
            <div class="item-row green"><span>Discount</span><span>-{{ c.discountAmount | currency: c.currency : 'symbol' : '1.0-2' }}</span></div>
            <div class="item-row"><span>Tax</span><span>{{ c.taxAmount | currency: c.currency : 'symbol' : '1.0-2' }}</span></div>
            <div class="item-row total"><span>Total Payable</span><strong>{{ c.totalAmount | currency: c.currency : 'symbol' : '1.0-2' }}</strong></div>
          </aside>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .container { max-width: 1180px; margin: 0 auto; padding: 32px 24px; }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pvx-accent); }
      h1 { font-family: var(--pvx-font-serif); font-size: 32px; margin: 4px 0 22px; }
      .err { padding: 12px 16px; background: #fee2e2; color: #991b1b; border-radius: 10px; margin-bottom: 16px; font-size: 13px; }
      .grid { display: grid; grid-template-columns: 1.45fr 1fr; gap: 28px; align-items: start; }
      .panel { background: #ffffff; border: 1px solid var(--pvx-border); border-radius: 18px; padding: 26px; }
      .panel h2 { font-family: var(--pvx-font-serif); font-size: 21px; margin: 0 0 18px; }
      .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
      .full { grid-column: 1 / -1; }
      .btn-pay { width: 100%; background: var(--pvx-primary); color: #fff; border: none; border-radius: 12px; padding: 15px; font-size: 15px; font-weight: 700; cursor: pointer; }
      .btn-pay:disabled { opacity: 0.5; }
      .item-row { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; font-size: 14px; color: #475569; }
      .item-row.green { color: #16a34a; font-weight: 600; }
      .item-row.total { font-size: 18px; color: var(--pvx-ink); padding-top: 12px; border-top: 1px solid var(--pvx-border); margin-top: 8px; }
      .divider { height: 1px; background: var(--pvx-border); margin: 12px 0; }
      @media (max-width: 860px) { .grid { grid-template-columns: 1fr; } }
    `,
  ],
})
export class CheckoutPageComponent implements OnInit {
  private readonly api = inject(StorefrontApiService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  readonly paymentMethods = signal<any[]>([]);
  readonly cart = signal<any>(null);
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    recipientName: ['', Validators.required],
    phone: ['', Validators.required],
    line1: ['', Validators.required],
    city: ['', Validators.required],
    state: ['', Validators.required],
    postalCode: ['', Validators.required],
    country: ['India', Validators.required],
    paymentProvider: ['COD', Validators.required],
  });

  ngOnInit(): void {
    this.api.getCart().subscribe({ next: (c) => this.cart.set(c), error: () => {} });
    this.api.getPublicPaymentMethods().subscribe({
      next: (methods) => {
        this.paymentMethods.set(methods);
        if (methods.length > 0) this.form.patchValue({ paymentProvider: methods[0].provider });
      },
      error: () => {},
    });
  }

  placeOrder(): void {
    if (this.form.invalid) return;
    this.submitting.set(true);
    this.error.set(null);
    const v = this.form.getRawValue();
    this.api
      .checkout({
        paymentProvider: v.paymentProvider,
        shippingAddress: {
          recipientName: v.recipientName,
          phone: v.phone,
          line1: v.line1,
          city: v.city,
          state: v.state,
          postalCode: v.postalCode,
          country: v.country,
        },
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          void this.router.navigate(['/orders']);
        },
        error: (err) => {
          this.submitting.set(false);
          this.error.set(err?.error?.error?.message || 'Checkout failed.');
        },
      });
  }
}
