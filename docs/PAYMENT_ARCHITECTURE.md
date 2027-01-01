# PIVEXA TECHNOLOGIES — Payment Gateway Architecture

## 1. Strict Dual-System Separation

PIVEXA enforces complete architectural, database, credential, and accounting separation between **SaaS subscription billing** and **tenant storefront commerce payments**:

| Dimension | A. PIVEXA Subscription Payments | B. Tenant Customer Payments |
| :--- | :--- | :--- |
| **Payer -> Payee** | Business Owner (Tenant) -> PIVEXA Technologies | End Shopper (Customer) -> Individual Tenant Business |
| **Database Tables** | `Subscription`, `SubscriptionInvoice`, `PlatformPayment` | `Order`, `StorePayment`, `Refund`, `TenantPaymentConnection` |
| **Credentials Source** | Environment / Secret Manager (`PLATFORM_*`) | Per-tenant encrypted `TenantPaymentConnection` (AES-256-GCM) |
| **Webhook Route** | `POST /api/v1/platform-billing/webhooks/:provider` | `POST /api/v1/payments/webhooks/:tenantSlug/:provider` |
| **Supported Modes** | PIVEXA's own merchant account (Razorpay / Cashfree / PhonePe) | **Mode 1 (Default):** Tenant-owned gateway account<br>**Mode 2 (Optional):** Provider-approved Route / Split-Settlement product |

> **Compliance Rule:** PIVEXA will NEVER pool tenant customer sales into PIVEXA's ordinary merchant account for manual payout without formal payment-aggregator / approved route-settlement agreements and legal compliance.

---

## 2. Provider Adapter Pattern

All providers implement a common backend interface (`PaymentProviderAdapter`):

```ts
export interface PaymentProviderAdapter {
  readonly provider: 'RAZORPAY' | 'CASHFREE' | 'PHONEPE';
  createOrder(input: CreateGatewayOrderInput, config: ProviderConfig): Promise<GatewayOrderResult>;
  verifyPayment(input: VerifyPaymentInput, config: ProviderConfig): Promise<PaymentVerificationResult>;
  verifyWebhookSignature(rawBody: Buffer, headers: Record<string, string>, webhookSecret: string): boolean;
  parseWebhookEvent(payload: unknown): NormalizedWebhookEvent;
  createRefund(input: CreateRefundInput, config: ProviderConfig): Promise<GatewayRefundResult>;
}
```

---

## 3. End-to-End Checkout & Verification Flow

```mermaid
sequenceDiagram
    participant C as Customer (Web/Flutter)
    participant API as PIVEXA NestJS API
    participant DB as PostgreSQL
    participant GW as Tenant Payment Gateway

    C->>API: POST /api/v1/checkout (cart, address, provider)
    API->>DB: TX: Lock InventoryBalance, reserve stock, create Order(PENDING) + StorePayment(PENDING)
    API->>GW: Server-side createOrder(amount, currency, orderRef) using tenant credentials
    GW-->>API: providerOrderId
    API->>DB: Save providerOrderId on StorePayment
    API-->>C: Return orderId, providerOrderId, publicKey (NEVER secret key)
    C->>GW: Complete checkout in provider SDK / hosted checkout
    GW-->>C: Payment callback (paymentId, signature)
    C->>API: POST /api/v1/payments/verify (orderId, paymentId, signature)
    API->>GW: Verify signature + fetch authoritative payment status from gateway API
    GW-->>API: Status = CAPTURED
    API->>DB: TX: Mark StorePayment PAID, Order CONFIRMED, commit StockReservation, create StockMovement
    GW->>API: Async Webhook (payment.captured)
    API->>DB: Verify HMAC signature -> Insert WebhookEvent(provider, externalEventId) -> Idempotent no-op if already PAID
```

---

## 4. Non-Negotiable Security Rules

1. **Zero Card Storage**: Card numbers, CVV, and expiry never touch Angular, Flutter, or NestJS APIs—handled exclusively by gateway SDKs/hosted pages.
2. **Server-Side Amount Authority**: Payment amounts are calculated strictly on the server from database prices, taxes, coupons, and shipping—never from frontend totals.
3. **Never Trust Frontend Callbacks Alone**: A frontend success redirect only triggers server-side verification against the gateway API and/or signed webhook confirmation.
4. **Idempotent Webhooks**: `WebhookEvent` enforces `@@unique([provider, externalEventId])`. Duplicate deliveries return `200 OK` without double-committing stock, double-activating subscriptions, or duplicating invoices.
5. **Credential Encryption**: Tenant gateway secret keys and webhook secrets are encrypted at rest with AES-256-GCM before storage and decrypted only in memory during server-side gateway calls.
