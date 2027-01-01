# PIVEXA TECHNOLOGIES — Multi-Tenant E-Commerce SaaS Platform

A production-minded, subscription-based **Multi-Tenant E-Commerce SaaS Platform** owned by **PIVEXA TECHNOLOGIES**, enabling independent business owners to register, subscribe to configurable plans, and operate their own branded online stores across Web (Angular) and Mobile (Flutter) powered by a centralized NestJS + PostgreSQL backend.

---

## Platform Layers

1. **PIVEXA Master Admin** (`apps/web/master-admin`) — Central SaaS control plane for tenant lifecycle, configurable plans, subscriptions, platform billing, MRR/ARR analytics, audit logs, and audited support operations.
2. **Tenant Admin Dashboard** (`apps/web/tenant-admin`) — Isolated store management portal for business owners and staff (catalog, variants, inventory, orders, fulfilment, customers, coupons, QR codes, reports, payment gateway setup, AI clothing visualisation, Instagram campaign planner).
3. **Customer Storefront & Mobile App** (`apps/web/storefront`, `apps/mobile/customer-app`) — Tenant-branded responsive Angular storefront (subdomain/custom domain aware) and Flutter Android/iOS mobile app backed by the same `/api/v1` REST API.
4. **Core API** (`apps/api`) — Modular NestJS REST API with Prisma ORM, PostgreSQL, Redis/BullMQ, JWT + refresh-token rotation, RBAC, Swagger/OpenAPI, and strict multi-tenant isolation.

---

## Repository Structure

```text
pivexa/ (D:\Ecommerce)
├── apps/
│   ├── web/
│   │   ├── master-admin/       # Angular — PIVEXA Master Admin Portal
│   │   ├── tenant-admin/       # Angular — Tenant Store Admin Portal
│   │   └── storefront/         # Angular — Customer E-Commerce Website
│   ├── api/                    # NestJS — Multi-Tenant REST API (/api/v1)
│   └── mobile/
│       └── customer-app/       # Flutter — Customer Android & iOS App
├── database/
│   └── prisma/                 # Prisma schema, migrations, and dev seeds
├── packages/
│   ├── api-contracts/          # Shared TypeScript DTO/response contracts
│   ├── eslint-config/          # Shared ESLint rules
│   └── tsconfig/               # Shared strict TypeScript configs
├── infra/
│   ├── docker-compose.yml      # Local PostgreSQL, Redis, MinIO (S3)
│   └── nginx/                  # Reverse proxy & subdomain/domain routing
├── docs/                       # Architecture, DB, ERD, API, Security, Tenancy, Payments, Deployment
├── scripts/                    # Utility & backup/restore scripts
├── .github/workflows/          # CI pipelines
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## Documentation Index

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Multi-Tenancy & Data Isolation](docs/TENANCY.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [Entity Relationship Diagram (ERD)](docs/ERD.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Security Architecture](docs/SECURITY.md)
- [Payment Architecture](docs/PAYMENT_ARCHITECTURE.md)
- [Deployment & Operations](docs/DEPLOYMENT.md)
- [Phased Development Plan](docs/DEVELOPMENT_PLAN.md)

---

## Prerequisites

- **Node.js** LTS (v22+ or v24+) and **npm** (v10+)
- **Docker Desktop** (for PostgreSQL 16, Redis 7, MinIO object storage) — or local PostgreSQL 16 & Redis 7
- **Flutter SDK** (3.x stable) & **Dart SDK** (3.x) for the mobile application
- **Git**

---

## Quick Start (Available After Phase 2 Setup)

```bash
# 1. Copy environment template
cp .env.example .env

# 2. Start local infrastructure (PostgreSQL, Redis, MinIO)
docker compose -f infra/docker-compose.yml up -d

# 3. Install dependencies
npm install

# 4. Run Prisma migrations & local seed
npm run db:migrate
npm run db:seed

# 5. Start API and Web portals
npm run dev:api
npm run dev:master-admin
npm run dev:tenant-admin
npm run dev:storefront
```

---

## Security & Compliance Notes

- Platform subscription billing and tenant customer payments are strictly separated.
- Card details are never stored on PIVEXA servers.
- Tenant context is always derived from verified domain/subdomain mapping or authenticated tenant membership—never blindly trusted from client-supplied IDs.
- Never commit `.env` files, real API keys, private keys, or production database dumps.
