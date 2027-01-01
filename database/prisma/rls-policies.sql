-- ============================================================================
-- PIVEXA TECHNOLOGIES — PostgreSQL Row-Level Security (RLS) Defense-in-Depth
-- Apply after running Prisma migrations:
--   psql "$DATABASE_URL" -f database/prisma/rls-policies.sql
--
-- Usage in application transactions:
--   SET LOCAL app.current_tenant_id = '<tenant-uuid>';
--   SET LOCAL app.bypass_rls = 'off';
-- Platform-admin global queries explicitly set:
--   SET LOCAL app.bypass_rls = 'on';
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
  tenant_tables TEXT[] := ARRAY[
    'TenantMembership',
    'MembershipRole',
    'StoreSetting',
    'TenantPaymentConnection',
    'Category',
    'Product',
    'ProductImage',
    'ProductVariant',
    'ProductQrCode',
    'InventoryBalance',
    'StockMovement',
    'StockReservation',
    'Customer',
    'CustomerAddress',
    'WishlistItem',
    'Cart',
    'CartItem',
    'Coupon',
    'Order',
    'OrderItem',
    'OrderStatusHistory',
    'StorePayment',
    'Refund',
    'Review',
    'AiVisualisationJob',
    'InstagramCampaign'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS pivexa_tenant_isolation ON %I;', tbl);
    EXECUTE format(
      $policy$
      CREATE POLICY pivexa_tenant_isolation ON %I
      USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR "tenantId"::text = current_setting('app.current_tenant_id', true)
      )
      WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR "tenantId"::text = current_setting('app.current_tenant_id', true)
      );
      $policy$,
      tbl
    );
  END LOOP;
END $$;
