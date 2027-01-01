# PIVEXA TECHNOLOGIES — Entity Relationship Diagram (ERD)

## 1. Platform, Tenancy, RBAC & Subscriptions

```mermaid
erDiagram
    PlatformUser ||--o{ TenantMembership : "belongs to"
    PlatformUser ||--o{ UserSession : "owns"
    PlatformUser ||--o{ SupportImpersonationSession : "initiates"

    Tenant ||--o{ TenantDomain : "maps"
    Tenant ||--o{ TenantMembership : "has staff"
    Tenant ||--|| StoreSetting : "configures"
    Tenant ||--o{ TenantPaymentConnection : "connects gateway"
    Tenant ||--o{ Subscription : "subscribes"
    Tenant ||--o{ SupportImpersonationSession : "target of"

    TenantMembership ||--o{ MembershipRole : "assigned"
    Role ||--o{ MembershipRole : "granted via"
    Role ||--o{ RolePermission : "includes"
    Permission ||--o{ RolePermission : "bound to"

    Plan ||--o{ PlanFeature : "defines"
    Plan ||--o{ Subscription : "governs"
    Subscription ||--o{ SubscriptionInvoice : "generates"
    Subscription ||--o{ PlatformPayment : "paid via"
    SubscriptionInvoice ||--o{ PlatformPayment : "settled by"
```

---

## 2. Tenant Catalog, Inventory, QR & Value-Add Modules

```mermaid
erDiagram
    Tenant ||--o{ Category : "owns"
    Category ||--o{ Category : "parent of"
    Category ||--o{ Product : "contains"

    Tenant ||--o{ Product : "owns"
    Product ||--o{ ProductImage : "has"
    Product ||--o{ ProductVariant : "has"
    Product ||--o{ ProductQrCode : "identified by"
    Product ||--o{ InventoryBalance : "tracked in"
    ProductVariant ||--o{ InventoryBalance : "tracked in"

    InventoryBalance ||--o{ StockMovement : "logs"
    InventoryBalance ||--o{ StockReservation : "holds"

    Tenant ||--o{ FileAsset : "stores"
    Tenant ||--o{ AiVisualisationJob : "runs"
    Product ||--o{ AiVisualisationJob : "visualised by"
    Tenant ||--o{ InstagramCampaign : "plans"
    Product ||--o{ InstagramCampaign : "promoted by"
```

---

## 3. Customers, Carts, Checkout, Orders, Payments & Compliance

```mermaid
erDiagram
    Tenant ||--o{ Customer : "serves"
    Customer ||--o{ CustomerAddress : "saves"
    Customer ||--o{ WishlistItem : "bookmarks"
    Customer ||--o{ Cart : "uses"
    Customer ||--o{ Order : "places"
    Customer ||--o{ Review : "writes"

    Cart ||--o{ CartItem : "contains"
    Product ||--o{ CartItem : "added to"
    ProductVariant ||--o{ CartItem : "selected in"

    Tenant ||--o{ Coupon : "issues"
    Order ||--o{ OrderItem : "consists of"
    Order ||--o{ OrderStatusHistory : "tracks"
    Order ||--o{ StorePayment : "paid via"
    Order ||--o{ Refund : "refunded via"
    StorePayment ||--o{ Refund : "source of"

    Tenant ||--o{ Notification : "dispatches"
    Tenant ||--o{ AuditLog : "records"
    Tenant ||--o{ WebhookEvent : "ingests"
```
