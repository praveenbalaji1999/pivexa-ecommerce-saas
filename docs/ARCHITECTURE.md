# PIVEXA TECHNOLOGIES — System Architecture

## 1. Architectural Vision

PIVEXA is a **multi-tenant SaaS e-commerce platform** designed around three cleanly separated user surfaces consuming one unified, modular NestJS backend API (`/api/v1`), backed by PostgreSQL (with strict tenant scoping), Redis/BullMQ (caching and asynchronous workflows), and S3-compatible object storage.

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        MA["Master Admin Web\n(Angular)"]
        TA["Tenant Admin Web\n(Angular)"]
        SF["Customer Storefront Web\n(Angular — Subdomain / Custom Domain)"]
        MOB["Customer Mobile App\n(Flutter — Android & iOS)"]
    end

    subgraph Edge["Edge / Reverse Proxy"]
        NGINX["Nginx / Cloud Load Balancer\nTLS Termination, Host Header Preservation"]
    end

    subgraph Backend["PIVEXA Core API (NestJS — /api/v1)"]
        MW["Request ID, Rate Limiting,\nTenant Resolver, JWT & RBAC Guards"]
        MOD_PLAT["Platform Modules\nTenants, Plans, Subscriptions,\nPlatform Billing, Audit Logs"]
        MOD_COMM["Tenant Commerce Modules\nCatalog, Inventory, Customers,\nCarts, Checkout, Orders, Fulfilment"]
        MOD_ADD["Value-Add Modules\nQR, Reports, Notifications,\nAI Visualisation, IG Campaigns"]
        WORKERS["BullMQ Background Workers\nRenewals, Webhooks, Invoices,\nEmails, Stock Expiry, AI Jobs"]
    end

    subgraph Data["Data & External Services"]
        PG["PostgreSQL 16\n(Prisma ORM + Tenant Indexes + RLS)"]
        REDIS["Redis 7\n(Cache, Queues, Rate-Limit Store)"]
        S3["S3 / MinIO Object Storage\n(Tenant-Prefixed Assets)"]
        PGW_P["Platform Payment Gateways\n(Razorpay / Cashfree / PhonePe)"]
        PGW_T["Tenant Payment Gateways\n(Tenant-Owned / Approved Route)"]
        AI["External AI Image Service\n(Optional, Backend-Only)"]
    end

    MA & TA & SF & MOB --> NGINX --> MW
    MW --> MOD_PLAT & MOD_COMM & MOD_ADD
    MOD_PLAT & MOD_COMM & MOD_ADD --> PG
    MOD_PLAT & MOD_COMM & MOD_ADD --> REDIS
    REDIS --> WORKERS --> PG
    MOD_COMM & MOD_ADD --> S3
    MOD_PLAT --> PGW_P
    MOD_COMM --> PGW_T
    MOD_ADD --> AI
```

---

## 2. Three-Layer Platform Separation

| Layer | Surface | Audience | Primary Auth Scope | Tenant Context Source |
| :--- | :--- | :--- | :--- | :--- |
| **Layer 1: Master Admin** | `apps/web/master-admin` | PIVEXA platform admins & support | `PlatformUser` + Platform Roles | Global (no tenant lock; audited impersonation when authorized) |
| **Layer 2: Tenant Admin** | `apps/web/tenant-admin` | Subscribed business owners & staff | `PlatformUser` + `TenantMembership` + Tenant Roles | Authenticated `membership.tenantId` verified against DB |
| **Layer 3: Customer Apps** | `apps/web/storefront` & `apps/mobile/customer-app` | End shoppers of a specific store | `Customer` (tenant-scoped) | Verified `Host` / `X-Store-Host` mapped to `TenantDomain` |

---

## 3. Monorepo Architecture

- **`apps/api`**: Modular NestJS application with strict layering (`Controller -> Service -> Prisma/Repository`), DTO validation via `class-validator`, OpenAPI docs via `@nestjs/swagger`, and structured JSON logging.
- **`apps/web/*`**: Three independent Angular applications sharing a consistent design system, token architecture, and API contract types (`packages/api-contracts`). Separating the three bundles prevents admin code from leaking into customer storefronts and allows independent scaling and deployment.
- **`apps/mobile/customer-app`**: Feature-first Flutter application targeting Android & iOS, communicating strictly via `/api/v1` REST APIs with secure token storage.
- **`database/prisma`**: Single source of truth for schema, SQL migrations, RLS policies, and local development seed scripts.
- **`packages/*`**: Shared TypeScript contracts, ESLint rules, and strict `tsconfig` presets.

---

## 4. Key Non-Functional Patterns

1. **Entitlement & Quota Enforcement**: A central `EntitlementService` evaluates active `Subscription` + `Plan` + `PlanFeature` records on the backend before allowing writes that consume plan quotas (products, staff, monthly orders, storage bytes, AI jobs) or gated features.
2. **Transactional Integrity**: Checkout stock reservation, stock deduction, order creation, subscription state transitions, and webhook ingestion run inside Prisma database transactions (`$transaction`) with row-level locking where concurrency applies.
3. **Asynchronous Processing (BullMQ)**:
   - Subscription renewal reminders, grace-period checks, and automatic expiry/suspension.
   - Reservation timeout cleanup (releasing expired cart/checkout stock holds).
   - Asynchronous invoice PDF generation, email/FCM notification dispatch, and AI visualisation jobs.
4. **Observability**: Every HTTP request receives a correlation `X-Request-Id`, logged with `tenantId` (when resolved), `actorId`, route, status code, and latency.
