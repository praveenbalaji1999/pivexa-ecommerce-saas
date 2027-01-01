# PIVEXA TECHNOLOGIES — Privacy & Data Protection Policy

**Effective Date:** January 1, 2027  
**Data Fiduciary / Processor:** PIVEXA TECHNOLOGIES  
**Privacy Contact:** `privacy@pivexa.in` *(replace with your official email)*

> **Alignment Notice:** Drafted in alignment with India's **Information Technology Act, 2000** (SPDI Rules) and the **Digital Personal Data Protection (DPDP) Act, 2023**. Please update your official grievance contact details before commercial launch.

---

## 1. Two Distinct Roles Under This Policy
Because PIVEXA is a multi-tenant SaaS platform, data falls into two strictly separated categories:
1. **Merchant Account Data (PIVEXA as Data Fiduciary):** Information provided by business owners and staff who register for PIVEXA (business name, owner name, email, phone, address, subscription invoices, audit logs).
2. **Storefront Shopper Data (PIVEXA as Data Processor; Merchant as Data Fiduciary):** Information entered by end-customers shopping on an individual Merchant's store (customer name, email, phone, delivery addresses, wishlist, cart, order history). Each Merchant independently controls and owns their own store's customer data.

---

## 2. Information We Collect
- **Account & Identity Data:** Full name, email address, phone number, business name, business category, and store address.
- **Store Operations Data:** Product catalog, pricing, wholesale purchase cost (visible strictly to authorized Merchant admins), stock balances, online orders, and counter POS bills.
- **Uploaded Media:** Product photographs, hero banner videos/images, and optional AI reference images stored under strictly tenant-scoped paths (`tenants/<tenantId>/...`).
- **Security & Audit Metadata:** IP addresses, user-agent strings, refresh-token session records, login timestamps, and administrative audit logs.
- **Payment Information (Zero Card Storage):** We **never** collect, process, or store raw credit/debit card numbers, CVVs, or UPI PINs. Online payments are processed directly by verified PCI-DSS compliant payment gateways (e.g., Razorpay, Cashfree, PhonePe). Merchant payment gateway API secrets are encrypted at rest using **AES-256-GCM**.

---

## 3. How We Use Data
We use collected data strictly to:
- Provision and isolate each Merchant's storefront, dashboard, and mobile API access;
- Process orders, inventory reservations, POS billing, tax invoices, and profit analytics;
- Manage PIVEXA SaaS subscriptions, renewal reminders, and billing invoices;
- Prevent fraud, unauthorized cross-tenant access, brute-force logins, and malicious file uploads;
- Deliver requested optional features (such as AI clothing previews via configured external AI providers).

We **never sell** Merchant data or Shopper data to third parties or share one Merchant's customer list with another Merchant.

---

## 4. Multi-Tenant Security & Protection Controls
- **Tenant Isolation:** Every database query is scoped to a verified `tenantId` resolved from authenticated sessions or verified store domains, reinforced by PostgreSQL Row-Level Security (RLS) policies.
- **Password & Session Security:** Passwords are salted and hashed (never stored in plain text). Sessions use short-lived JWT access tokens with rotating refresh tokens and revocation support.
- **Upload Validation:** All image and video uploads undergo server-side binary signature (magic-byte) validation and size/quota enforcement.

---

## 5. Third-Party Sub-Processors
To operate the Platform, limited data may pass through trusted infrastructure providers configured by PIVEXA or the Merchant:
- Cloud hosting & managed PostgreSQL database providers;
- Payment gateways selected by PIVEXA (for SaaS subscriptions) or by each Merchant (for customer orders);
- External AI visual generation providers (only when a Merchant actively submits an AI Virtual Try-On job with explicit consent);
- Transactional email (SMTP) providers for verification, password resets, and order updates.

---

## 6. Data Retention & Deletion Rights
- **Active Accounts:** Data is retained while your subscription or customer account remains active.
- **Cancelled Tenants:** Store data is retained for **30 days** post-cancellation to allow CSV export or reactivation, after which it is scheduled for permanent deletion (excluding statutory tax/accounting records required by Indian law).
- **Your Rights:** You may request access, correction, export, or deletion of your personal data by emailing `privacy@pivexa.in` (for Merchant accounts) or contacting the specific Merchant store directly (for Storefront shopper accounts).

---

## 7. Grievance Officer
**Data Protection & Grievance Officer — PIVEXA TECHNOLOGIES**  
Email: `privacy@pivexa.in`  
Response SLA: Within 7 business days (and final resolution within 30 days as prescribed under Indian law).
