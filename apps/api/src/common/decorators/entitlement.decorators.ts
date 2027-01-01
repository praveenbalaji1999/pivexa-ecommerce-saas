import { SetMetadata } from '@nestjs/common';

export type QuotaResource = 'products' | 'staff' | 'orders' | 'storage';

export const REQUIRE_FEATURE_KEY = 'pivexa:requireFeature';
export const REQUIRE_QUOTA_KEY = 'pivexa:requireQuota';

export const RequireFeature = (featureKey: string) =>
  SetMetadata(REQUIRE_FEATURE_KEY, featureKey.toUpperCase());

export const RequireQuota = (resource: QuotaResource) =>
  SetMetadata(REQUIRE_QUOTA_KEY, resource);
