# PIVEXA TECHNOLOGIES — Deployment & Operations Guide

## 1. Local Development Infrastructure

Local dependencies are provisioned via `infra/docker-compose.yml`:
- **PostgreSQL 16** (`5432`) — Primary relational database
- **Redis 7** (`6379`) — Caching, rate limiting, BullMQ queues
- **MinIO** (`9000` API / `9001` Console) — S3-compatible object storage for product images, QR PDFs, invoices, and AI previews
- **Mailpit** (`1025` SMTP / `8025` Web UI) — Local email testing

---

## 2. Production Topology

- **Reverse Proxy / Ingress (Nginx / Cloud LB)**:
  - `admin.pivexa.com` -> Master Admin Angular static build (CDN / Nginx)
  - `app.pivexa.com` -> Tenant Admin Angular static build
  - `*.pivexa.com` & verified custom domains -> Customer Storefront Angular build (with SSR / pre-rendered meta tags for SEO)
  - `api.pivexa.com` -> NestJS API cluster (stateless horizontal scaling behind LB)
- **Background Workers**: Dedicated BullMQ worker process(es) running the same NestJS image with worker entrypoint for subscription renewals, stock reservation cleanup, notifications, and AI jobs.
- **Managed Stateful Services**:
  - Managed PostgreSQL 16 (Multi-AZ, automated daily snapshots + Point-in-Time Recovery / WAL archiving)
  - Managed Redis 7 (with persistence for BullMQ queues)
  - Cloud Object Storage (AWS S3 / Cloudflare R2 / GCS) with private buckets for invoices and signed/CDN URLs for catalog media.

---

## 3. Environment & Secret Management

- Production secrets (`DATABASE_URL`, `JWT_*`, `CREDENTIALS_ENCRYPTION_KEY`, payment provider secrets, AI API keys) are injected via the cloud secret manager (AWS Secrets Manager / Vault / GCP Secret Manager)—never baked into Docker images or committed to Git.
- Every deployment runs `npx prisma migrate deploy` as a release job before rolling out API replicas.

---

## 4. Production Docker Builds & Backup / Restore Drills

### Building Production Images
```bash
# Core NestJS API
docker build -f infra/docker/api.Dockerfile -t pivexa-api:latest .

# Three Independent Angular Web Portals
docker build -f infra/docker/web.Dockerfile --build-arg APP_NAME=master-admin -t pivexa-master-admin:latest .
docker build -f infra/docker/web.Dockerfile --build-arg APP_NAME=tenant-admin -t pivexa-tenant-admin:latest .
docker build -f infra/docker/web.Dockerfile --build-arg APP_NAME=storefront -t pivexa-storefront:latest .
```

### Automated Backups & Restore Verification
- **Automated Backups**: Daily logical (`pg_dump --format=custom`) + continuous WAL archiving with 30-day retention.
- **PowerShell Scripts (Windows / CI)**:
  ```powershell
  .\scripts\backup-db.ps1 -DatabaseUrl "$env:DATABASE_URL"
  .\scripts\restore-db.ps1 -BackupFile ".\backups\pivexa_backup_YYYYMMDD_HHMMSS.dump" -TargetDatabaseUrl "$env:RESTORE_DATABASE_URL"
  ```
- **POSIX Restore Drill**:
  ```bash
  # Backup
  pg_dump "$DATABASE_URL" --format=custom --file="pivexa_backup_$(date +%Y%m%d_%H%M%S).dump"

  # Restore to isolated verification database
  pg_restore --clean --if-exists --no-owner --dbname="$RESTORE_DATABASE_URL" pivexa_backup.dump
  ```
- **CI/CD (`.github/workflows/ci.yml`)**:
  - Lint -> Typecheck -> Prisma validate -> Unit tests -> Integration & Tenant Isolation tests -> Production builds for API & all 3 Angular apps -> Flutter analyze & widget tests.
