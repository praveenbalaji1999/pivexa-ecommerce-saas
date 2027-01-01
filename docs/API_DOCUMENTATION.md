# PIVEXA TECHNOLOGIES — REST API Documentation Overview

All endpoints are served under **`/api/v1`** with OpenAPI/Swagger UI available at **`/api/v1/docs`** in non-production environments (and gated in production).

---

## 1. Standard Conventions

- **Base URL**: `https://api.pivexa.com/api/v1` (Local: `http://localhost:3000/api/v1`)
- **Authentication**: `Authorization: Bearer <accessToken>`
- **Tenant Resolution**:
  - Storefront/Mobile: Derived from `Host` or verified `X-Store-Domain` header.
  - Tenant Admin: Derived from authenticated membership scope (`X-Tenant-Slug` verified against user's active `TenantMembership`).
- **Standard Success Envelope**:
```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "req_01J...",
    "page": 1,
    "limit": 20,
    "total": 145
  }
}
```
- **Standard Error Envelope**:
```json
{
  "success": false,
  "error": {
    "code": "PLAN_LIMIT_EXCEEDED",
    "message": "Maximum product limit (100) reached for your Starter plan.",
    "details": []
  },
  "meta": {
    "requestId": "req_01J...",
    "timestamp": "2026-12-29T16:30:00.000Z"
  }
}
```

---

## 2. Endpoint Groups (`/api/v1/*`)

| Group | Base Path | Scope | Core Operations |
| :--- | :--- | :--- | :--- |
| **Auth** | `/auth` | Public / Auth | Platform & tenant register, login, refresh rotation, logout, forgot/reset password, email verify, active sessions |
| **Users** | `/users` | Platform / Self | Profile, password change, platform admin user CRUD |
| **Tenants** | `/tenants` | Platform / Owner | Self-registration, master-admin CRUD, approve/activate/suspend/block/reactivate, usage metrics, onboarding, support impersonation |
| **Tenant Domains** | `/tenant-domains` | Tenant / Platform | Subdomain provisioning, custom domain add, DNS verification, primary toggle |
| **Memberships & RBAC** | `/tenant-memberships`, `/roles` | Tenant / Platform | Staff invite, role assignment, permission catalog, custom tenant roles |
| **Plans** | `/plans` | Public / Platform | Dynamic CRUD for plans & features, activate/deactivate, public pricing feed |
| **Subscriptions** | `/subscriptions` | Tenant / Platform | Start trial, subscribe, upgrade/downgrade, cancel, renew, grace period, history, entitlement snapshot |
| **Platform Billing** | `/platform-billing` | Tenant / Platform | Create SaaS payment order, verify payment, list invoices, download invoice, platform billing webhooks (`/webhooks/platform/:provider`) |
| **Payment Providers** | `/payment-providers` | Tenant | Configure tenant gateway credentials (encrypted), test mode toggle, enable/disable, COD settings |
| **Store Settings** | `/store-settings` | Tenant / Storefront | Branding, colors, SEO metadata, tax defaults, currency, contact info |
| **Categories** | `/categories` | Tenant / Storefront | Hierarchical CRUD, active filter, storefront tree |
| **Catalog / Products** | `/products` | Tenant / Storefront | Product & variant CRUD, image linking, search, facet filters, sorting, archive |
| **Inventory** | `/inventory` | Tenant | Balances, stock-in/out/adjustment, low-stock alerts, movement history, reservation audit |
| **Customers** | `/customers` | Tenant / Customer | Storefront customer register/login/profile, addresses, wishlist, tenant admin customer directory & spend summary |
| **Carts** | `/carts` | Customer (Storefront) | Get/merge cart, add/update/remove items, apply/remove coupon |
| **Checkout** | `/checkout` | Customer (Storefront) | Validate stock & coupon, create stock reservation, create Order + StorePayment order |
| **Orders & Fulfilment** | `/orders`, `/fulfilment` | Tenant / Customer | Order list/detail, status transitions, shipping/tracking updates, invoice view, cancel/return |
| **Store Payments & Refunds** | `/payments`, `/refunds` | Tenant / Customer / Webhook | Server-side verification, tenant webhook endpoint (`/webhooks/tenant/:tenantSlug/:provider`), refund initiation & tracking |
| **Coupons** | `/coupons` | Tenant / Customer | CRUD, eligibility validation |
| **Reviews** | `/reviews` | Tenant / Customer | Submit verified review, approve/reject moderation, product ratings summary |
| **QR Management** | `/qr` | Tenant / Storefront | Generate product/variant QR, printable label templates (SVG/PDF), public scan lookup resolving strictly to owning tenant |
| **Reports** | `/reports` | Platform / Tenant | Master Admin MRR/ARR/churn/plan analytics; Tenant sales, product, inventory, customer, revenue reports with date range & CSV export |
| **Files** | `/files` | Auth | Presigned upload / validated upload, tenant-scoped asset listing & deletion |
| **Notifications** | `/notifications` | Auth | In-app notifications list, mark read, preferences |
| **AI Visualisation** | `/ai-visualisation` | Tenant (Plan-gated) | Upload garment & optional human reference with consent, submit job, check status, attach output to product, usage meter |
| **Instagram Campaigns** | `/instagram-campaigns` | Tenant (Plan-gated) | Campaign creative workspace, caption/hashtag helper, campaign brief, ad checklist, UTM tracking |
| **Audit Logs** | `/audit-logs` | Platform / Tenant | Filterable immutable audit trail (Master Admin global; Tenant Admin scoped to own tenant) |
