import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

type LegalTab = 'terms' | 'privacy' | 'refund' | 'aup';

@Component({
  selector: 'pvx-sf-legal',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="legal-wrap">
      <div class="legal-head">
        <span class="eyebrow">PIVEXA TECHNOLOGIES · LEGAL &amp; COMPLIANCE CENTER</span>
        <h1>SaaS Terms, Privacy &amp; Platform Policies</h1>
        <p>Clear, transparent terms governing PIVEXA multi-tenant e-commerce stores, merchant data ownership, direct payments, and shopper privacy.</p>
      </div>

      <div class="tabs" role="tablist">
        <button type="button" [class.active]="tab() === 'terms'" (click)="tab.set('terms')">Terms of Service</button>
        <button type="button" [class.active]="tab() === 'privacy'" (click)="tab.set('privacy')">Privacy Policy</button>
        <button type="button" [class.active]="tab() === 'refund'" (click)="tab.set('refund')">Refund &amp; Cancellation</button>
        <button type="button" [class.active]="tab() === 'aup'" (click)="tab.set('aup')">Acceptable Use</button>
      </div>

      <article class="doc-card">
        @if (tab() === 'terms') {
          <span class="doc-meta">Effective Date: January 1, 2027 · Governed by the Laws of India</span>
          <h2>PIVEXA SaaS Terms of Service</h2>
          <h3>1. Software Provider Role &amp; Independent Merchants</h3>
          <p>PIVEXA TECHNOLOGIES provides a multi-tenant e-commerce SaaS platform enabling independent business owners ("Merchants") to operate their own branded online websites, mobile apps, inventory systems, and in-store POS billing counters. PIVEXA is a technology provider and is not the seller of record for products sold by individual Merchants.</p>

          <h3>2. Direct Merchant Payments (Zero Funds Holding)</h3>
          <p>Customer payments for products go directly into each Merchant's own configured payment gateway (Razorpay, Cashfree, PhonePe) or Cash on Delivery (COD). PIVEXA never pools, holds, or manually distributes Merchant sales proceeds. Each Merchant is solely responsible for GST invoicing, shipping, returns, and customer refunds.</p>

          <h3>3. Tenant Data Ownership &amp; 30-Day Export Guarantee</h3>
          <p>Each Merchant retains <strong>100% ownership</strong> of their products, photos, banner videos, wholesale cost records, sales ledgers, and customer lists. Strict database tenant isolation (including PostgreSQL Row-Level Security) prevents cross-tenant data access. If a subscription is cancelled, PIVEXA preserves store data for <strong>30 calendar days</strong> so the Merchant can export Sales, Inventory, and Customer CSV files.</p>

          <h3>4. Subdomains &amp; Custom Domains</h3>
          <p>Every store receives a free platform subdomain during trial/subscription. Eligible paid plans unlock connecting the Merchant's own independent domain (e.g., <code>yourbrand.in</code> or <code>yourbrand.com</code>) via DNS CNAME so no PIVEXA branding appears in their customer URL.</p>

          <h3>5. Subscriptions, Renewals &amp; Grace Period</h3>
          <p>Plan quotas (products, staff, monthly orders, storage, AI previews) are enforced server-side. Failed renewal payments enter a Grace Period for retry before any suspension. Audited Support Access by PIVEXA admins requires a logged ticket reason and expires automatically.</p>

          <h3>6. AI Virtual Try-On Disclaimer</h3>
          <p>AI-generated clothing previews are visual approximations only and do not guarantee exact garment fit, drape, colour accuracy, or fabric texture. Merchants must hold explicit consent before uploading any human reference photograph.</p>

          <h3>7. Governing Law &amp; Grievance Contact</h3>
          <p>Governed by the laws of India. Liability is capped at SaaS subscription fees paid in the preceding 3 months. Contact: <strong>support&#64;pivexa.in</strong>.</p>
        } @else if (tab() === 'privacy') {
          <span class="doc-meta">Aligned with India IT Act, 2000 &amp; DPDP Act, 2023</span>
          <h2>Privacy &amp; Data Protection Policy</h2>
          <h3>1. Merchant Data vs. Shopper Data</h3>
          <p>PIVEXA acts as Data Fiduciary for Merchant account records (business name, owner email/phone, SaaS billing) and strictly as Data Processor for Storefront shopper records (owned independently by each Merchant store). We never sell Merchant or Shopper data and never share customer lists across stores.</p>

          <h3>2. Zero Card Storage &amp; Encryption</h3>
          <p>PIVEXA never collects or stores raw credit/debit card numbers, CVVs, or UPI PINs. Online payments are processed by PCI-DSS compliant gateways. Merchant gateway secrets are encrypted at rest using <strong>AES-256-GCM</strong>. Passwords are salted and hashed; sessions use rotating refresh tokens.</p>

          <h3>3. Tenant-Scoped Media &amp; Upload Security</h3>
          <p>Uploaded product photos, hero videos, and AI reference images are stored under tenant-isolated paths and undergo strict server-side binary signature (magic-byte) validation.</p>

          <h3>4. Your Rights &amp; Grievance Officer</h3>
          <p>You may request access, correction, CSV export, or deletion of your account data via <strong>privacy&#64;pivexa.in</strong> (response within 7 business days).</p>
        } @else if (tab() === 'refund') {
          <span class="doc-meta">PIVEXA SaaS Billing vs. Merchant Store Orders</span>
          <h2>Refund &amp; Cancellation Policy</h2>
          <h3>1. Customer Product Orders (Shopper → Merchant)</h3>
          <p>Product returns, exchanges, and order refunds are handled directly by the individual Merchant store you purchased from. Unshipped eligible orders can be cancelled anytime from <strong>My Orders</strong>.</p>

          <h3>2. PIVEXA Free Trial &amp; Subscription Cancellation</h3>
          <p>New stores begin with a ₹0 Free Trial and may stop anytime with zero charges. Paid Monthly or Annual subscriptions can be cancelled before renewal; your store stays active through the end of the already-paid period, followed by a 30-day CSV export window.</p>

          <h3>3. SaaS Refund Eligibility</h3>
          <p>Monthly plans are non-refundable once the billing cycle starts (except verified duplicate charges, refunded within 5–7 business days). First-time Annual plan purchases may request a refund within <strong>7 calendar days</strong> minus payment gateway fees. Billing support: <strong>billing&#64;pivexa.in</strong>.</p>
        } @else {
          <span class="doc-meta">Platform Safety &amp; Compliance</span>
          <h2>Acceptable Use Policy (AUP)</h2>
          <h3>1. Prohibited Goods</h3>
          <p>Stores may not sell illegal items, counterfeit/pirated goods, narcotics, weapons, unlicensed prescription medicines, or items banned by Indian law or their payment gateway.</p>

          <h3>2. Photo Consent &amp; Genuine Media</h3>
          <p>Merchants may only upload product photos and banner videos they have rights to use, and must obtain explicit consent before uploading any human photo into AI Virtual Try-On.</p>

          <h3>3. Security &amp; Enforcement</h3>
          <p>Attempting to probe, scrape, bypass tenant boundaries, or abuse API/AI quotas results in audited suspension or account termination. Report abuse to <strong>abuse&#64;pivexa.in</strong>.</p>
        }

        <div class="doc-foot">
          <a routerLink="/register-store" class="btn-dark">Register Your Store →</a>
          <a routerLink="/" class="btn-light">Back to Storefront</a>
        </div>
      </article>
    </div>
  `,
  styles: [
    `
      .legal-wrap { max-width: 960px; margin: 0 auto; padding: 36px 24px 56px; }
      .eyebrow { font-size: 11px; font-weight: 800; letter-spacing: 0.14em; color: var(--pvx-accent, #b45309); }
      .legal-head h1 { font-family: var(--pvx-font-serif); font-size: 34px; margin: 6px 0 8px; }
      .legal-head p { margin: 0 0 22px; color: #475569; font-size: 14.5px; line-height: 1.6; }
      .tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 18px; }
      .tabs button { border: 1px solid #cbd5e1; background: #fff; border-radius: 10px; padding: 9px 16px; font-size: 13px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .tabs button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
      .doc-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 18px; padding: 28px 32px; box-shadow: 0 10px 28px rgba(15, 23, 42, 0.04); }
      .doc-meta { display: inline-block; font-size: 11.5px; font-weight: 700; color: #059669; background: #ecfdf5; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px; }
      .doc-card h2 { font-family: var(--pvx-font-serif); font-size: 26px; margin: 0 0 16px; color: #0f172a; }
      .doc-card h3 { font-size: 15.5px; font-weight: 800; margin: 18px 0 6px; color: #0f172a; }
      .doc-card p { margin: 0 0 10px; font-size: 14px; line-height: 1.7; color: #334155; }
      .doc-foot { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 26px; padding-top: 18px; border-top: 1px solid #e2e8f0; }
      .btn-dark { background: #0f172a; color: #fff; text-decoration: none; padding: 10px 18px; border-radius: 10px; font-size: 13.5px; font-weight: 700; }
      .btn-light { border: 1px solid #cbd5e1; color: #0f172a; text-decoration: none; padding: 10px 18px; border-radius: 10px; font-size: 13.5px; font-weight: 700; }
    `,
  ],
})
export class LegalPageComponent implements OnInit {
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
