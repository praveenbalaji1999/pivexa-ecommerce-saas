# PIVEXA TECHNOLOGIES — Multi-Tenancy & Data Isolation

## 1. Tenancy Model

PIVEXA uses a **Shared Database, Shared Schema with Mandatory `tenantId` Isolation** in PostgreSQL, reinforced by **application-level guards**, **Prisma tenant-scoping extensions**, **tenant-aware composite constraints**, and **PostgreSQL Row-Level Security (RLS)** as defense-in-depth.

This model supports thousands of SMEs cost-effectively while keeping operational migrations, backups, and analytics manageable.

---

## 2. Record Classification

### Platform-Level Records (No `tenantId`, or nullable `tenantId`)
- `PlatformUser`, `UserSession`
- `Role`, `Permission`, `RolePermission` (with `scope: PLATFORM | TENANT`)
- `Plan`, `PlanFeature`
- `Tenant`, `TenantDomain`
- `Subscription`, `SubscriptionInvoice`, `PlatformPayment`
- `SupportImpersonationSession`
- `AuditLog` (`tenantId` nullable for global platform events)
- `WebhookEvent` (`tenantId` nullable for platform billing webhooks)

### Tenant-Owned Records (Mandatory non-null `tenantId`)
- `TenantMembership`, `MembershipRole`, `StoreSetting`, `TenantPaymentConnection`
- `Category`, `Product`, `ProductImage`, `ProductVariant`, `ProductQrCode`
- `InventoryBalance`, `StockMovement`, `StockReservation`
- `Customer`, `CustomerAddress`, `WishlistItem`, `Cart`, `CartItem`
- `Coupon`, `Order`, `OrderItem`, `OrderStatusHistory`, `StorePayment`, `Refund`, `Review`
- `FileAsset`, `Notification`, `AiVisualisationJob`, `InstagramCampaign`

---

## 3. Secure Tenant Context Resolution

**Golden Rule:** Never trust a raw `tenantId` sent from the browser or mobile client body/query parameters.

### A. Storefront & Mobile Customer Requests
1. Request arrives with `Host` (web, e.g., `shop-a.pivexa.com` or `brand.example.com`) or `X-Store-Domain` (mobile app bound to a configured tenant domain/slug).
2. `TenantResolutionMiddleware` normalizes the host and looks up a **verified, active** `TenantDomain` record (cached in Redis with short TTL + explicit invalidation on domain/status change).
3. Verifies `tenant.status` allows storefront access (`ACTIVE`, `TRIAL`, or `GRACE_PERIOD`; `SUSPENDED` / `BLOCKED` / `EXPIRED` returns `403 TENANT_UNAVAILABLE`).
4. Attaches immutable `request.tenantContext = { tenantId, slug, domain, status }` via `AsyncLocalStorage`.
5. For authenticated customer endpoints, JWT `tid` claim MUST match `request.tenantContext.tenantId`; any mismatch is rejected with `403`.

### B. Tenant Admin Requests
1. Authenticated `PlatformUser` selects an active workspace (by tenant slug/id in auth exchange or verified membership header).
2. `TenantMembershipGuard` validates:
   - The JWT `sub` belongs to an active `TenantMembership` for that `tenantId`.
   - The tenant is not `BLOCKED` (suspended tenants may still access billing/renewal endpoints only).
   - The user holds required RBAC `Permission` codes for the route.
3. All downstream queries use `request.tenantContext.tenantId` derived from the verified membership—never from untrusted request payloads.

### C. Master Admin & Audited Support Access
- Master Admin routes require `PlatformUser` with `PLATFORM_*` roles and explicit `@PlatformOnly()` decorator.
- Support impersonation creates a short-lived `SupportImpersonationSession` (requires explicit `support:impersonate` permission, mandatory `reason`, max 30-minute `expiresAt`, and immutable `AuditLog` entries for session start, every mutating action, and termination).

---

## 4. Defense-in-Depth Isolation Controls

1. **Composite Constraints & Indexes**:
   - Every tenant-owned table indexes `(tenantId, ...)` as leading columns.
   - Unique keys are tenant-scoped: `@@unique([tenantId, slug])`, `@@unique([tenantId, sku])`, `@@unique([tenantId, email])`, `@@unique([tenantId, orderNumber])`.
2. **Scoped Repository / Prisma Extension**:
   - Tenant-scoped services obtain a tenant-bound Prisma helper that automatically injects `tenantId` on `create`, `findFirst`, `findMany`, `updateMany`, and `deleteMany` and verifies cross-relation ownership.
3. **PostgreSQL Row-Level Security (RLS)**:
   - Migration scripts enable RLS on tenant-owned tables with policy `tenant_id = current_setting('app.current_tenant_id', true)::uuid` for the application role (with explicit bypass flag only for platform-admin scoped queries).
4. **Tenant-Scoped Object Storage**:
   - All uploaded files are stored under `tenants/{tenantId}/{category}/{uuid}.{ext}` and tracked in `FileAsset` with `tenantId`. Signed URLs or deletion requests verify `FileAsset.tenantId === request.tenantContext.tenantId`.
5. **Automated Tenant Isolation Test Suite**:
   - Integration tests create Tenant A and Tenant B and verify that Tenant A tokens, cookies, IDs, slugs, QR codes, and webhooks can never read, modify, or delete Tenant B records across every module.
