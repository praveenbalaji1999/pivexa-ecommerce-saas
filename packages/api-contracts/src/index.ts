export interface ApiMeta {
  requestId: string;
  timestamp?: string;
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
  meta: ApiMeta;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type TenantStatus =
  | 'PENDING'
  | 'TRIAL'
  | 'ACTIVE'
  | 'GRACE_PERIOD'
  | 'SUSPENDED'
  | 'BLOCKED'
  | 'EXPIRED';

export type SubscriptionStatus =
  | 'TRIAL'
  | 'ACTIVE'
  | 'RENEWAL_DUE'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_FAILED'
  | 'GRACE_PERIOD'
  | 'PAST_DUE'
  | 'SUSPENDED'
  | 'CANCELLED'
  | 'EXPIRED';

export type BillingCycle = 'MONTHLY' | 'ANNUAL';

export type OrderStatus =
  | 'NEW'
  | 'PENDING'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RETURNED'
  | 'REFUNDED';

export type PaymentStatus =
  | 'PENDING'
  | 'AUTHORIZED'
  | 'PAID'
  | 'FAILED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type PaymentProviderCode = 'RAZORPAY' | 'CASHFREE' | 'PHONEPE' | 'COD' | 'MANUAL';

export interface HealthCheckDto {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  timestamp: string;
  database: 'connected' | 'disconnected';
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
}

export interface AuthUserProfileDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  isPlatformAdmin: boolean;
  emailVerified: boolean;
  activeTenantId?: string;
  permissions: string[];
}

export interface TenantSummaryDto {
  id: string;
  businessName: string;
  slug: string;
  businessCategory: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  country: string;
  status: TenantStatus;
  onboardingStep: number;
  createdAt: string;
}

export interface PlanFeatureDto {
  id?: string;
  featureKey: string;
  enabled: boolean;
  limitValue?: number | null;
}

export interface PlanDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthlyPrice: string | number;
  annualPrice: string | number;
  currency: string;
  trialDays: number;
  maxProducts: number;
  maxStaff: number;
  maxOrdersPerMonth: number;
  maxStorageMb: number;
  isActive: boolean;
  isPublic: boolean;
  allowUpgrade: boolean;
  allowDowngrade: boolean;
  sortOrder: number;
  features: PlanFeatureDto[];
  _count?: { subscriptions: number };
}

export interface PlatformAnalyticsDto {
  tenants: {
    total: number;
    active: number;
    trial: number;
    gracePeriod: number;
    suspended: number;
    expired: number;
    blocked: number;
    pending: number;
  };
  subscriptions: {
    totalSubscribers: number;
    active: number;
    trial: number;
    newLast30Days: number;
    cancelledLast30Days: number;
    renewalsDueNext7Days: number;
  };
  revenue: {
    currency: string;
    mrr: number;
    arr: number;
    collectedLast30Days: number;
    collectedLast365Days: number;
    failedPaymentsCount: number;
    paymentFailureRatePercent: number;
    renewalSuccessRatePercent: number;
  };
  planDistribution: Array<{
    planId: string;
    planCode: string;
    planName: string;
    subscriberCount: number;
  }>;
  recentRegistrations: Array<{
    id: string;
    businessName: string;
    slug: string;
    email: string;
    status: TenantStatus;
    createdAt: string;
  }>;
}
