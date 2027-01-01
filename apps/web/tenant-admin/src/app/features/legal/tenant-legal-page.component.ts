import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

type LegalTab = 'terms' | 'privacy' | 'refund' | 'aup';

@Component({
  selector: 'pvx-ta-legal',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="legal-page">
      <div class="legal-wrap">
        <div class="top-row">
          <div>
            <span class="eyebrow">PIVEXA TECHNOLOGIES · SAAS LEGAL &amp; POLICIES</span>
            <h1>Merchant Terms, Privacy &amp; Subscription Policies</h1>
          </div>
          <div class="top-links">
            <a routerLink="/register" class="btn-dark">Register Business</a>
            <a routerLink="/login" class="btn-light">Merchant Sign In</a>
          </div>
        </div>

        <div class="tabs">
          <button type="button" [class.active]="tab() === 'terms'" (click)="tab.set('terms')">Terms of Service</button>
          <button type="button" [class.active]="tab() === 'privacy'" (click)="tab.set('privacy')">Privacy Policy</button>
          <button type="button" [class.active]="tab() === 'refund'" (click)="tab.set('refund')">Refund &amp; Cancellation</button>
          <button type="button" [class.active]="tab() === 'aup'" (click)="tab.set('aup')">Acceptable Use</button>
        </div>

        <article class="doc-card">
          @if (tab() === 'terms') {
            <span class="pill">Effective January 1, 2027 · India Jurisdiction</span>
            <h2>PIVEXA SaaS Master Terms of Service</h2>
            <h3>1. Multi-Tenant SaaS Platform</h3>
            <p>PIVEXA provides subscription-based e-commerce software, storefront hosting, inventory control, and POS counter billing. Each Merchant operates independently and is the sole seller of record for customer orders, GST invoices, shipping, and product returns.</p>
            <h3>2. Direct Merchant Payments</h3>
            <p>All customer online payments go directly into the Merchant's own Razorpay, Cashfree, or PhonePe merchant account (or Cash on Delivery). PIVEXA never pools or holds tenant sales funds.</p>
            <h3>3. 100% Tenant Data Ownership &amp; 30-Day Export</h3>
            <p>Merchants own 100% of their product catalog, images, videos, wholesale costs, and customer records. Data is isolated per tenant in PostgreSQL with Row-Level Security. Upon cancellation, data remains available for 30 calendar days for CSV export.</p>
            <h3>4. Subdomains &amp; Custom Domains</h3>
            <p>Free trials run on <code>*.pivexa.in</code> subdomains. Paid plans unlock connecting the Merchant's own custom domain (e.g. <code>yourshop.in</code>) via DNS CNAME with zero PIVEXA branding in the customer URL.</p>
            <h3>5. Audited Support Access &amp; AI Disclaimer</h3>
            <p>Platform support access requires a logged reason and automatic expiry in audit logs. AI Virtual Try-On previews are visual approximations only and require model photo consent.</p>
          } @else if (tab() === 'privacy') {
            <span class="pill">IT Act 2000 &amp; DPDP Act 2023 Aligned</span>
            <h2>Privacy &amp; Data Protection Policy</h2>
            <h3>1. Strict Isolation &amp; Zero Selling of Data</h3>
            <p>PIVEXA acts as Data Fiduciary for Merchant billing accounts and strictly as Data Processor for Storefront shopper accounts. We never sell Merchant or Customer data or expose data across tenants.</p>
            <h3>2. Payment Security</h3>
            <p>Zero card numbers or UPI PINs are ever stored. Merchant payment gateway API secrets are encrypted at rest with AES-256-GCM. Passwords use salted cryptographic hashing.</p>
            <h3>3. Retention &amp; Grievance Officer</h3>
            <p>Cancelled tenant data is retained 30 days for export before scheduled deletion. Contact <strong>privacy&#64;pivexa.in</strong> for data access or deletion requests (7-business-day SLA).</p>
          } @else if (tab() === 'refund') {
            <span class="pill">SaaS Subscriptions &amp; Billing</span>
            <h2>Subscription Refund &amp; Cancellation Policy</h2>
            <h3>1. Free Trial</h3>
            <p>New merchants receive a ₹0 Free Trial and may stop anytime without charges.</p>
            <h3>2. Cancellation &amp; Refund Window</h3>
            <p>Subscriptions can be cancelled before the next renewal date; stores remain active through the paid billing period. Monthly plans are non-refundable once active (except duplicate charges, refunded in 5–7 business days). First-time Annual plans qualify for a 7-day refund minus payment gateway charges. Contact <strong>billing&#64;pivexa.in</strong>.</p>
            <h3>3. Shopper Product Refunds</h3>
            <p>Product refunds for online or counter sales are processed directly by each individual Merchant store.</p>
          } @else {
            <span class="pill">Safety &amp; Fair Usage</span>
            <h2>Acceptable Use Policy (AUP)</h2>
            <p>Merchants must not list illegal, counterfeit, or prohibited goods; must hold legal rights/consent for uploaded product images, banner videos, and human photos used in AI Virtual Try-On; and must not attempt to bypass tenant isolation or rate limits. Violations result in audited suspension or blocking. Report abuse to <strong>abuse&#64;pivexa.in</strong>.</p>
          }
        </article>
      </div>
    </div>
  `,
  styles: [
    `
      .legal-page { min-height: 100vh; background: #f8fafc; padding: 36px 20px; }
      .legal-wrap { max-width: 920px; margin: 0 auto; }
      .top-row { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
      .eyebrow { font-size: 11px; font-weight: 800; letter-spacing: 0.14em; color: #059669; }
      h1 { margin: 4px 0 0; font-size: 28px; font-weight: 800; color: #0f172a; }
      .top-links { display: flex; gap: 8px; }
      .btn-dark { background: #0f172a; color: #fff; text-decoration: none; padding: 9px 16px; border-radius: 10px; font-size: 13px; font-weight: 700; }
      .btn-light { border: 1px solid #cbd5e1; background: #fff; color: #0f172a; text-decoration: none; padding: 9px 16px; border-radius: 10px; font-size: 13px; font-weight: 700; }
      .tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
      .tabs button { border: 1px solid #cbd5e1; background: #fff; border-radius: 10px; padding: 8px 15px; font-size: 13px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .tabs button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
      .doc-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 18px; padding: 26px 30px; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.04); }
      .pill { display: inline-block; font-size: 11.5px; font-weight: 700; background: #ecfdf5; color: #047857; padding: 4px 10px; border-radius: 999px; margin-bottom: 10px; }
      .doc-card h2 { margin: 0 0 14px; font-size: 22px; font-weight: 800; }
      .doc-card h3 { margin: 16px 0 5px; font-size: 15px; font-weight: 800; color: #0f172a; }
      .doc-card p { margin: 0 0 8px; font-size: 14px; line-height: 1.65; color: #334155; }
    `,
  ],
})
export class TenantLegalPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly tab = signal<LegalTab>('terms');

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const t = params.get('section') as LegalTab | null;
      if (t && ['terms', 'privacy', 'refund', 'aup'].includes(t)) {
        this.tab.set(t);
      }
    });
  }
}
