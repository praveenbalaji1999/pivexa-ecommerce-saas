# PIVEXA TECHNOLOGIES — Security Architecture

## 1. Authentication & Session Management

- **Password Hashing**: `argon2id` (or `bcrypt` cost >= 12) with per-password random salts. Passwords are never logged or returned in DTOs.
- **Token Architecture**:
  - Short-lived JWT Access Tokens (`15m`), signed with `JWT_ACCESS_SECRET`, containing `sub`, `actorType` (`PLATFORM_USER` | `CUSTOMER`), `tid` (optional/required per scope), `sid` (session ID), and `roles`.
  - Opaque/JWT Refresh Tokens (`7d`), stored hashed (SHA-256) in `UserSession` with **refresh-token rotation** and **reuse detection** (reusing a rotated token revokes the entire session family).
- **Session Revocation**: Logout, password reset, role change, or admin suspension immediately revokes active `UserSession` rows.
- **Verification & Recovery**: Email/phone verification tokens and password-reset tokens are cryptographically random, stored hashed with short TTL (15–30 min), single-use.

---

## 2. Authorization (RBAC + Plan Entitlements)

Two independent checks guard protected routes:
1. **RBAC Guard (`PermissionsGuard`)**: Verifies the actor has all required permission codes (e.g., `products:write`, `orders:refund`, `staff:manage`, `platform:tenants:suspend`).
2. **Entitlement Guard (`EntitlementGuard`)**: Verifies the tenant's active `Subscription` and `Plan` permit the feature flag and have not exceeded numeric limits (`maxProducts`, `maxStaff`, `maxOrdersPerMonth`, `maxStorageBytes`, `maxAiJobsPerMonth`).

---

## 3. OWASP & Multi-Tenant Threat Mitigations

| Threat | Mitigation |
| :--- | :--- |
| **SQL Injection** | Parameterized queries exclusively via Prisma ORM; no raw SQL string interpolation. |
| **XSS** | Angular built-in sanitization, strict Content-Security-Policy (CSP) headers via `helmet`, HTML escaping for user-generated reviews/descriptions. |
| **CSRF** | Stateless `Authorization: Bearer` tokens for API calls; if cookies are used for refresh tokens, enforce `HttpOnly`, `Secure`, `SameSite=Strict/Lax`, and origin checks. |
| **IDOR / BOLA & Cross-Tenant Leakage** | Mandatory `tenantId` scoping on every query, verified membership/domain context, UUIDv4/ULID primary keys, automated cross-tenant tests. |
| **Privilege Escalation** | Explicit allowlist of DTO fields (`ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`); role assignment restricted to authorized owners/admins; server-derived actor/tenant IDs. |
| **Brute Force & Abuse** | `@nestjs/throttler` backed by Redis: strict rate limits on `/auth/login`, `/auth/forgot-password`, `/auth/register`, and public checkout endpoints. |
| **File Upload Attacks** | Magic-byte MIME validation (not just extension), allowlisted types (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), max size limits, randomized storage keys under `tenants/{tenantId}/`, no executable uploads. |
| **Webhook Spoofing & Replay** | Raw body HMAC signature verification per provider, timestamp tolerance check, unique `(provider, externalEventId)` persistence in `WebhookEvent` for idempotency. |
| **Secret Exposure** | `.env` gitignored; tenant gateway credentials encrypted at rest using AES-256-GCM (`CREDENTIALS_ENCRYPTION_KEY`); AI & platform provider keys strictly backend-only; sanitized error responses in production. |

---

## 4. Audit Logging

Every security-sensitive and administrative action writes an immutable `AuditLog` record containing:
- `id`, `tenantId` (nullable), `actorType`, `actorId`, `impersonatedById` (nullable)
- `action` (e.g., `TENANT_SUSPENDED`, `PLAN_UPDATED`, `ORDER_REFUNDED`, `PAYMENT_CONFIG_CHANGED`, `IMPERSONATION_STARTED`)
- `resourceType`, `resourceId`
- `beforeState`, `afterState` (redacted of secrets/PII where required)
- `ipAddress`, `userAgent`, `requestId`, `createdAt`
