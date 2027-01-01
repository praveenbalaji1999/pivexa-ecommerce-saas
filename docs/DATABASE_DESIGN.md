# PIVEXA TECHNOLOGIES — Database Design

## 1. Engine & Conventions

- **Database**: PostgreSQL 16+
- **ORM**: Prisma ORM (`database/prisma/schema.prisma`)
- **Primary Keys**: UUID (`@id @default(uuid())`) across all tables to prevent enumeration/IDOR.
- **Monetary Values**: `Decimal(12, 2)` (or integer minor units + ISO-4217 `currency` code); we standardize on `Decimal(12, 2)` with explicit `currency` (`INR`, `USD`, etc.) and round consistently in business logic.
- **Timestamps**: `createdAt DateTime @default(now())`, `updatedAt DateTime @updatedAt`, plus `deletedAt DateTime?` (soft delete) for archival entities (`Product`, `Category`, `Customer`, `Plan`).
- **Deletion Rules**:
  - Financial & legal records (`Order`, `StorePayment`, `Refund`, `SubscriptionInvoice`, `PlatformPayment`, `AuditLog`) use `Restrict`—never hard-deleted.
  - Child value objects (`ProductImage`, `CartItem`, `MembershipRole`) use `Cascade` where appropriate.

---

## 2. Model Inventory (Platform vs. Tenant Scope)

### A. Platform Identity, RBAC & Tenancy
| Model | Scope | Key Columns & Constraints |
| :--- | :--- | :--- |
| `PlatformUser` | Platform | `id`, `email` (unique), `phone`, `passwordHash`, `fullName`, `isPlatformAdmin`, `emailVerifiedAt`, `status`, `lastLoginAt` |
| `UserSession` | Platform/Customer | `id`, `platformUserId?`, `customerId?`, `tenantId?`, `refreshTokenHash` (unique), `familyId`, `userAgent`, `ipAddress`, `expiresAt`, `revokedAt` |
| `Tenant` | Platform | `id`, `businessName`, `slug` (unique), `businessCategory`, `email`, `phone`, `addressLine1`, `city`, `state`, `country`, `status` (`PENDING`, `TRIAL`, `ACTIVE`, `GRACE_PERIOD`, `SUSPENDED`, `BLOCKED`, `EXPIRED`), `onboardingStep` |
| `TenantDomain` | Platform (fk Tenant) | `id`, `tenantId`, `domain` (unique), `type` (`SUBDOMAIN`, `CUSTOM`), `isPrimary`, `verificationToken`, `verifiedAt`, `sslStatus` |
| `TenantMembership` | Tenant | `id`, `tenantId`, `userId`, `isOwner`, `status` (`INVITED`, `ACTIVE`, `SUSPENDED`), `@@unique([tenantId, userId])` |
| `Role` | Platform/Tenant | `id`, `tenantId?`, `code`, `name`, `scope` (`PLATFORM`, `TENANT`), `isSystem`, `@@unique([tenantId, code])` |
| `Permission` | Platform | `id`, `code` (unique, e.g. `products:write`), `module`, `description`, `scope` (`PLATFORM`, `TENANT`) |
| `RolePermission` | Platform | `roleId`, `permissionId`, `@@id([roleId, permissionId])` |
| `MembershipRole` | Tenant | `id`, `tenantId`, `membershipId`, `roleId`, `@@unique([membershipId, roleId])` |
| `SupportImpersonationSession` | Platform | `id`, `adminUserId`, `targetTenantId`, `reason`, `expiresAt`, `endedAt`, `createdAt` |

### B. Subscription Plans & Platform Billing (PIVEXA SaaS Revenue)
| Model | Scope | Key Columns & Constraints |
| :--- | :--- | :--- |
| `Plan` | Platform | `id`, `code` (unique), `name`, `description`, `monthlyPrice`, `annualPrice`, `currency`, `trialDays`, `maxProducts`, `maxStaff`, `maxOrdersPerMonth`, `maxStorageMb`, `isActive`, `isPublic`, `sortOrder`, `allowUpgrade`, `allowDowngrade` |
| `PlanFeature` | Platform | `id`, `planId`, `featureKey`, `enabled`, `limitValue?`, `@@unique([planId, featureKey])` |
| `Subscription` | Platform (fk Tenant) | `id`, `tenantId`, `planId`, `billingCycle` (`MONTHLY`, `ANNUAL`), `status` (`TRIAL`, `ACTIVE`, `RENEWAL_DUE`, `PAYMENT_PENDING`, `PAYMENT_FAILED`, `GRACE_PERIOD`, `PAST_DUE`, `SUSPENDED`, `CANCELLED`, `EXPIRED`), `startDate`, `currentPeriodStart`, `currentPeriodEnd`, `trialEndsAt?`, `graceEndsAt?`, `cancelAtPeriodEnd`, `cancelledAt?`, `autoRenew` |
| `SubscriptionInvoice` | Platform (fk Tenant) | `id`, `tenantId`, `subscriptionId`, `invoiceNumber` (unique), `subtotal`, `taxAmount`, `totalAmount`, `currency`, `status` (`DRAFT`, `OPEN`, `PAID`, `VOID`, `UNCOLLECTIBLE`), `dueDate`, `paidAt?`, `pdfAssetId?` |
| `PlatformPayment` | Platform (fk Tenant) | `id`, `tenantId`, `subscriptionId`, `invoiceId`, `provider` (`RAZORPAY`, `CASHFREE`, `PHONEPE`, `MANUAL`), `providerOrderId`, `providerPaymentId?`, `amount`, `currency`, `status`, `failureReason?`, `idempotencyKey` (unique), `metadataJson` |

### C. Tenant Store Settings & Payment Connections
| Model | Scope | Key Columns & Constraints |
| :--- | :--- | :--- |
| `StoreSetting` | Tenant | `id`, `tenantId` (unique), `storeName`, `tagline`, `logoAssetId?`, `faviconAssetId?`, `primaryColor`, `secondaryColor`, `currency`, `timezone`, `taxEnabled`, `defaultTaxRate`, `supportEmail`, `supportPhone`, `seoTitle`, `seoDescription`, `socialLinksJson` |
| `TenantPaymentConnection` | Tenant | `id`, `tenantId`, `provider` (`RAZORPAY`, `CASHFREE`, `PHONEPE`, `COD`), `mode` (`TENANT_DIRECT`, `MARKETPLACE_ROUTE`), `isEnabled`, `isTestMode`, `publicKey`, `encryptedCredentials` (AES-256-GCM), `encryptedWebhookSecret`, `verifiedAt?`, `@@unique([tenantId, provider])` |

### D. Catalog, Variants, QR & Inventory
| Model | Scope | Key Columns & Constraints |
| :--- | :--- | :--- |
| `Category` | Tenant | `id`, `tenantId`, `parentId?`, `name`, `slug`, `description?`, `imageAssetId?`, `isActive`, `sortOrder`, `@@unique([tenantId, slug])` |
| `Product` | Tenant | `id`, `tenantId`, `categoryId?`, `name`, `slug`, `sku`, `barcode?`, `description`, `purchasePrice`, `sellingPrice`, `discountPrice?`, `taxRate`, `status` (`DRAFT`, `ACTIVE`, `ARCHIVED`), `isFeatured`, `@@unique([tenantId, slug])`, `@@unique([tenantId, sku])` |
| `ProductImage` | Tenant | `id`, `tenantId`, `productId`, `fileAssetId`, `altText?`, `sortOrder`, `isPrimary` |
| `ProductVariant` | Tenant | `id`, `tenantId`, `productId`, `sku`, `barcode?`, `size?`, `colour?`, `material?`, `attributesJson?`, `purchasePrice`, `sellingPrice`, `discountPrice?`, `isActive`, `@@unique([tenantId, sku])` |
| `ProductQrCode` | Tenant | `id`, `tenantId`, `productId`, `variantId?`, `qrCodeToken` (unique), `labelFormat`, `scanCount`, `lastScannedAt?` |
| `InventoryBalance` | Tenant | `id`, `tenantId`, `productId`, `variantId?`, `onHandQty`, `reservedQty`, `lowStockThreshold`, `version` (optimistic locking), `@@unique([tenantId, productId, variantId])` |
| `StockMovement` | Tenant | `id`, `tenantId`, `inventoryBalanceId`, `type` (`STOCK_IN`, `STOCK_OUT`, `ADJUSTMENT`, `ORDER_RESERVE`, `ORDER_COMMIT`, `ORDER_RELEASE`, `RETURN_RESTOCK`), `quantityDelta`, `referenceType?`, `referenceId?`, `note?`, `performedById?` |
| `StockReservation` | Tenant | `id`, `tenantId`, `inventoryBalanceId`, `cartId?`, `orderId?`, `quantity`, `status` (`ACTIVE`, `COMMITTED`, `RELEASED`, `EXPIRED`), `expiresAt` |

### E. Customers, Carts, Coupons, Orders, Fulfilment & Reviews
| Model | Scope | Key Columns & Constraints |
| :--- | :--- | :--- |
| `Customer` | Tenant | `id`, `tenantId`, `email`, `phone?`, `passwordHash`, `fullName`, `status` (`ACTIVE`, `BLOCKED`), `emailVerifiedAt?`, `@@unique([tenantId, email])` |
| `CustomerAddress` | Tenant | `id`, `tenantId`, `customerId`, `label`, `recipientName`, `phone`, `line1`, `line2?`, `city`, `state`, `postalCode`, `country`, `isDefault` |
| `WishlistItem` | Tenant | `id`, `tenantId`, `customerId`, `productId`, `variantId?`, `@@unique([tenantId, customerId, productId, variantId])` |
| `Cart` | Tenant | `id`, `tenantId`, `customerId?`, `sessionToken?`, `couponCode?`, `currency`, `expiresAt` |
| `CartItem` | Tenant | `id`, `tenantId`, `cartId`, `productId`, `variantId?`, `quantity`, `unitPriceSnapshot` |
| `Coupon` | Tenant | `id`, `tenantId`, `code`, `type` (`PERCENTAGE`, `FIXED`), `value`, `minOrderAmount?`, `maxDiscountAmount?`, `usageLimit?`, `usageCount`, `startsAt`, `endsAt`, `isActive`, `@@unique([tenantId, code])` |
| `Order` | Tenant | `id`, `tenantId`, `customerId`, `orderNumber`, `orderStatus` (`NEW`, `PENDING`, `CONFIRMED`, `PROCESSING`, `SHIPPED`, `DELIVERED`, `CANCELLED`, `RETURNED`, `REFUNDED`), `paymentStatus` (`PENDING`, `AUTHORIZED`, `PAID`, `FAILED`, `PARTIALLY_REFUNDED`, `REFUNDED`), `subtotal`, `discountAmount`, `taxAmount`, `shippingAmount`, `totalAmount`, `currency`, `shippingAddressJson`, `billingAddressJson`, `trackingNumber?`, `carrier?`, `@@unique([tenantId, orderNumber])` |
| `OrderItem` | Tenant | `id`, `tenantId`, `orderId`, `productId`, `variantId?`, `productNameSnapshot`, `skuSnapshot`, `quantity`, `unitPrice`, `taxAmount`, `totalAmount` |
| `OrderStatusHistory` | Tenant | `id`, `tenantId`, `orderId`, `fromStatus?`, `toStatus`, `note?`, `changedById?`, `createdAt` |
| `StorePayment` | Tenant | `id`, `tenantId`, `orderId`, `provider`, `providerOrderId`, `providerPaymentId?`, `amount`, `currency`, `status`, `failureReason?`, `idempotencyKey` (unique), `rawResponseJson` |
| `Refund` | Tenant | `id`, `tenantId`, `orderId`, `storePaymentId`, `providerRefundId?`, `amount`, `currency`, `reason`, `status` (`PENDING`, `PROCESSED`, `FAILED`), `initiatedById` |
| `Review` | Tenant | `id`, `tenantId`, `productId`, `customerId`, `orderId?`, `rating` (1–5), `title?`, `comment?`, `status` (`PENDING`, `APPROVED`, `REJECTED`), `@@unique([tenantId, productId, customerId])` |

### F. Assets, Notifications, Value-Add & Compliance
| Model | Scope | Key Columns & Constraints |
| :--- | :--- | :--- |
| `FileAsset` | Tenant (nullable for platform) | `id`, `tenantId?`, `storageKey` (unique), `bucket`, `mimeType`, `sizeBytes`, `purpose`, `uploadedById?` |
| `Notification` | Platform/Tenant | `id`, `tenantId?`, `recipientType`, `recipientId`, `channel` (`IN_APP`, `EMAIL`, `PUSH`), `title`, `body`, `dataJson`, `readAt?`, `sentAt?` |
| `AiVisualisationJob` | Tenant | `id`, `tenantId`, `productId?`, `requestedById`, `garmentAssetId`, `referenceAssetId?`, `prompt`, `consentAccepted`, `provider`, `status` (`QUEUED`, `PROCESSING`, `COMPLETED`, `FAILED`), `outputAssetId?`, `estimatedCostUsd?`, `errorMessage?` |
| `InstagramCampaign` | Tenant | `id`, `tenantId`, `productId?`, `title`, `creativeAssetId?`, `caption`, `hashtagsJson`, `briefText`, `checklistJson`, `utmCampaign`, `status` (`DRAFT`, `READY`, `ARCHIVED`) |
| `AuditLog` | Platform/Tenant | `id`, `tenantId?`, `actorType`, `actorId`, `impersonatedById?`, `action`, `resourceType`, `resourceId?`, `beforeJson?`, `afterJson?`, `ipAddress?`, `userAgent?`, `requestId?`, `createdAt` |
| `WebhookEvent` | Platform/Tenant | `id`, `tenantId?`, `scope` (`PLATFORM_BILLING`, `TENANT_PAYMENT`), `provider`, `externalEventId`, `eventType`, `payloadJson`, `signatureVerified`, `status` (`RECEIVED`, `PROCESSED`, `FAILED`), `processedAt?`, `errorMessage?`, `@@unique([provider, externalEventId])` |

---

## 3. Critical Indexing & Concurrency Strategy

- **Tenant-Leading Composite Indexes**: `(tenantId, createdAt DESC)`, `(tenantId, status)`, `(tenantId, categoryId, status)`, `(tenantId, customerId, createdAt DESC)`.
- **Overselling Prevention**: During checkout, the API acquires a row-level lock (`SELECT ... FOR UPDATE`) on `InventoryBalance` inside a Prisma interactive transaction, verifies `onHandQty - reservedQty >= requestedQty`, increments `reservedQty`, and creates a `StockReservation` with a 15-minute `expiresAt`. On payment confirmation, `onHandQty` and `reservedQty` are decremented atomically and a `StockMovement(ORDER_COMMIT)` is recorded.
