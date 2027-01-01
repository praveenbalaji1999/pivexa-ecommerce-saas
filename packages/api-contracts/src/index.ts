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

export interface BusinessCategoryGroup {
  group: string;
  options: string[];
}

export const CUSTOM_BUSINESS_CATEGORY_VALUE = '__OTHER__';

export const BUSINESS_CATEGORY_GROUPS: BusinessCategoryGroup[] = [
  {
    group: 'Fashion & Apparel',
    options: [
      'Clothing & Apparel Boutique',
      'Sarees, Silk & Ethnic Wear',
      'Menswear & Tailoring',
      'Kids & Baby Wear',
      'Footwear & Leather Goods',
      'Jewellery, Watches & Accessories',
    ],
  },
  {
    group: 'Grocery, Food & Health',
    options: [
      'Supermarket & Grocery Store',
      'Bakery, Sweets & Confectionery',
      'Organic, Farm Fresh & Dairy',
      'Pharmacy & Healthcare Store',
      'Cosmetics, Beauty & Personal Care',
    ],
  },
  {
    group: 'Automotive, Mobile & Electronics',
    options: [
      'Automobile & Spare Parts',
      'Mobile Phones & Accessories Shop',
      'Electronics, Computers & Appliances',
      'Hardware, Tools & Electricals',
    ],
  },
  {
    group: 'Home, Lifestyle & Specialty',
    options: [
      'Furniture & Home Decor',
      'Kitchenware & Crockery',
      'Sports, Fitness & Outdoor',
      'Toys, Games & Gift Shop',
      'Books & Stationery',
      'Optical & Eyewear',
      'Pet Supplies & Care',
    ],
  },
];

export const INDUSTRY_STARTER_CATEGORIES: Record<string, string[]> = {
  'Clothing & Apparel Boutique': ["Men's Wear", "Women's Wear", 'Ethnic & Festive', 'Kids Wear', 'Accessories'],
  'Sarees, Silk & Ethnic Wear': ['Silk Sarees', 'Cotton & Handloom', 'Kurtas & Sets', 'Lehengas & Festive', 'Dupattas & Stoles'],
  'Menswear & Tailoring': ['Shirts', 'Trousers & Chinos', 'Denim & Casuals', 'Ethnic Kurtas', 'Suits & Blazers'],
  'Kids & Baby Wear': ['Boys Apparel', 'Girls Apparel', 'Infant Essentials', 'Festive Kids Wear', 'Footwear & Accessories'],
  'Footwear & Leather Goods': ['Casual Shoes', 'Formal Footwear', 'Sandals & Ethnic', 'Handbags & Wallets', 'Belts & Accessories'],
  'Jewellery, Watches & Accessories': ['Necklaces & Chains', 'Earrings & Bangles', 'Rings & Bracelets', 'Watches', 'Bridal & Festive'],
  'Supermarket & Grocery Store': ['Staples & Grains', 'Snacks & Beverages', 'Dairy & Bakery', 'Household & Cleaning', 'Personal Care'],
  'Bakery, Sweets & Confectionery': ['Cakes & Pastries', 'Traditional Sweets', 'Breads & Buns', 'Cookies & Namkeen', 'Gift Hampers'],
  'Organic, Farm Fresh & Dairy': ['Fresh Vegetables', 'Fresh Fruits', 'Milk & Dairy', 'Organic Pulses & Oils', 'Honey & Spices'],
  'Pharmacy & Healthcare Store': ['Medicines & OTC', 'Vitamins & Supplements', 'Personal Hygiene', 'Medical Devices', 'Baby & Mom Care'],
  'Cosmetics, Beauty & Personal Care': ['Skincare', 'Makeup', 'Haircare', 'Fragrances', 'Grooming Essentials'],
  'Automobile & Spare Parts': ['Engine & Mechanical', 'Brakes & Suspension', 'Electrical & Lighting', 'Oils & Lubricants', 'Body & Accessories'],
  'Mobile Phones & Accessories Shop': ['Smartphones', 'Cases & Covers', 'Chargers & Cables', 'Audio & Earbuds', 'Screen Guards'],
  'Electronics, Computers & Appliances': ['Laptops & Desktops', 'Accessories & Peripherals', 'Home Appliances', 'Audio & TV', 'Smart Gadgets'],
  'Hardware, Tools & Electricals': ['Hand & Power Tools', 'Electrical Switches & Wires', 'Plumbing & Fittings', 'Paints & Adhesives', 'Safety Gear'],
  'Furniture & Home Decor': ['Living Room', 'Bedroom', 'Lighting & Lamps', 'Wall Art & Decor', 'Furnishings & Rugs'],
  'Kitchenware & Crockery': ['Cookware', 'Dinnerware & Crockery', 'Storage Containers', 'Kitchen Tools', 'Small Appliances'],
  'Sports, Fitness & Outdoor': ['Gym & Fitness', 'Cricket & Team Sports', 'Activewear', 'Cycling & Outdoor', 'Supplements & Gear'],
  'Toys, Games & Gift Shop': ['Educational Toys', 'Board Games', 'Soft Toys', 'Party Supplies', 'Gift Sets'],
  'Books & Stationery': ['Books & Novels', 'School Supplies', 'Office Stationery', 'Art & Craft', 'Notebooks & Planners'],
  'Optical & Eyewear': ['Eyeglasses', 'Sunglasses', 'Contact Lenses', 'Computer Glasses', 'Frames & Cases'],
  'Pet Supplies & Care': ['Dog Food & Treats', 'Cat Food & Litter', 'Grooming & Hygiene', 'Toys & Leashes', 'Beds & Accessories'],
};
