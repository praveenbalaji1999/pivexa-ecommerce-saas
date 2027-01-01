/**
 * PIVEXA TECHNOLOGIES — Local Development Seed Script
 * Seeds default RBAC permissions, system roles, sample configurable plans,
 * and a local Master Admin account. NEVER run with default credentials in production.
 */
import { PrismaClient, RoleScope } from '@prisma/client';
import * as crypto from 'node:crypto';

const prisma = new PrismaClient();

const PERMISSIONS: Array<{ code: string; module: string; description: string; scope: RoleScope }> = [
  // Platform permissions
  { code: 'platform:dashboard:read', module: 'platform', description: 'View platform analytics', scope: RoleScope.PLATFORM },
  { code: 'platform:tenants:read', module: 'tenants', description: 'View all tenants', scope: RoleScope.PLATFORM },
  { code: 'platform:tenants:write', module: 'tenants', description: 'Create, edit, approve, suspend tenants', scope: RoleScope.PLATFORM },
  { code: 'platform:plans:manage', module: 'plans', description: 'Create and edit subscription plans', scope: RoleScope.PLATFORM },
  { code: 'platform:subscriptions:manage', module: 'subscriptions', description: 'Manage tenant subscriptions', scope: RoleScope.PLATFORM },
  { code: 'platform:billing:read', module: 'billing', description: 'View platform invoices and payments', scope: RoleScope.PLATFORM },
  { code: 'platform:support:impersonate', module: 'support', description: 'Initiate audited tenant support access', scope: RoleScope.PLATFORM },
  { code: 'platform:audit:read', module: 'audit', description: 'View platform audit logs', scope: RoleScope.PLATFORM },

  // Tenant permissions
  { code: 'tenant:dashboard:read', module: 'dashboard', description: 'View store dashboard', scope: RoleScope.TENANT },
  { code: 'tenant:settings:manage', module: 'settings', description: 'Manage store settings and domains', scope: RoleScope.TENANT },
  { code: 'tenant:payments:manage', module: 'payments', description: 'Configure tenant payment gateways', scope: RoleScope.TENANT },
  { code: 'tenant:subscription:manage', module: 'subscriptions', description: 'Manage store subscription & billing', scope: RoleScope.TENANT },
  { code: 'tenant:staff:manage', module: 'staff', description: 'Invite staff and assign roles', scope: RoleScope.TENANT },
  { code: 'tenant:categories:read', module: 'categories', description: 'View categories', scope: RoleScope.TENANT },
  { code: 'tenant:categories:write', module: 'categories', description: 'Create, edit, delete categories', scope: RoleScope.TENANT },
  { code: 'tenant:products:read', module: 'products', description: 'View products', scope: RoleScope.TENANT },
  { code: 'tenant:products:write', module: 'products', description: 'Create, edit, archive products', scope: RoleScope.TENANT },
  { code: 'tenant:inventory:read', module: 'inventory', description: 'View inventory balances and history', scope: RoleScope.TENANT },
  { code: 'tenant:inventory:write', module: 'inventory', description: 'Adjust stock and manage alerts', scope: RoleScope.TENANT },
  { code: 'tenant:orders:read', module: 'orders', description: 'View orders', scope: RoleScope.TENANT },
  { code: 'tenant:orders:write', module: 'orders', description: 'Update order status and fulfilment', scope: RoleScope.TENANT },
  { code: 'tenant:orders:refund', module: 'orders', description: 'Initiate order refunds', scope: RoleScope.TENANT },
  { code: 'tenant:customers:read', module: 'customers', description: 'View customers', scope: RoleScope.TENANT },
  { code: 'tenant:customers:write', module: 'customers', description: 'Manage customer status', scope: RoleScope.TENANT },
  { code: 'tenant:coupons:manage', module: 'coupons', description: 'Manage discount coupons', scope: RoleScope.TENANT },
  { code: 'tenant:reviews:moderate', module: 'reviews', description: 'Approve or reject product reviews', scope: RoleScope.TENANT },
  { code: 'tenant:reports:read', module: 'reports', description: 'View and export store reports', scope: RoleScope.TENANT },
  { code: 'tenant:qr:manage', module: 'qr', description: 'Generate and print product QR codes', scope: RoleScope.TENANT },
  { code: 'tenant:ai:use', module: 'ai', description: 'Use AI clothing visualisation', scope: RoleScope.TENANT },
  { code: 'tenant:marketing:manage', module: 'marketing', description: 'Manage Instagram campaigns', scope: RoleScope.TENANT },
  { code: 'tenant:audit:read', module: 'audit', description: 'View tenant audit logs', scope: RoleScope.TENANT },
];

const SAMPLE_PLANS = [
  {
    code: 'free-trial',
    name: 'Free Trial',
    description: '14-day evaluation plan to set up your online storefront.',
    monthlyPrice: 0,
    annualPrice: 0,
    trialDays: 14,
    maxProducts: 25,
    maxStaff: 2,
    maxOrdersPerMonth: 50,
    maxStorageMb: 256,
    sortOrder: 1,
    features: [
      { featureKey: 'QR_CODES', enabled: true },
      { featureKey: 'CUSTOM_DOMAIN', enabled: false },
      { featureKey: 'AI_VISUALISATION', enabled: false, limitValue: 0 },
      { featureKey: 'INSTAGRAM_CAMPAIGNS', enabled: false },
    ],
  },
  {
    code: 'starter',
    name: 'Starter',
    description: 'Essential tools for growing retail businesses.',
    monthlyPrice: 999,
    annualPrice: 9990,
    trialDays: 14,
    maxProducts: 250,
    maxStaff: 5,
    maxOrdersPerMonth: 1000,
    maxStorageMb: 2048,
    sortOrder: 2,
    features: [
      { featureKey: 'QR_CODES', enabled: true },
      { featureKey: 'CUSTOM_DOMAIN', enabled: true },
      { featureKey: 'AI_VISUALISATION', enabled: true, limitValue: 10 },
      { featureKey: 'INSTAGRAM_CAMPAIGNS', enabled: true },
    ],
  },
  {
    code: 'professional',
    name: 'Professional',
    description: 'Advanced inventory, staff roles, analytics and AI previews.',
    monthlyPrice: 2499,
    annualPrice: 24990,
    trialDays: 14,
    maxProducts: 2500,
    maxStaff: 15,
    maxOrdersPerMonth: 10000,
    maxStorageMb: 10240,
    sortOrder: 3,
    features: [
      { featureKey: 'QR_CODES', enabled: true },
      { featureKey: 'CUSTOM_DOMAIN', enabled: true },
      { featureKey: 'AI_VISUALISATION', enabled: true, limitValue: 50 },
      { featureKey: 'INSTAGRAM_CAMPAIGNS', enabled: true },
    ],
  },
  {
    code: 'enterprise',
    name: 'Enterprise',
    description: 'High-volume commerce with priority support and custom limits.',
    monthlyPrice: 7999,
    annualPrice: 79990,
    trialDays: 14,
    maxProducts: 50000,
    maxStaff: 100,
    maxOrdersPerMonth: 250000,
    maxStorageMb: 102400,
    sortOrder: 4,
    features: [
      { featureKey: 'QR_CODES', enabled: true },
      { featureKey: 'CUSTOM_DOMAIN', enabled: true },
      { featureKey: 'AI_VISUALISATION', enabled: true, limitValue: 250 },
      { featureKey: 'INSTAGRAM_CAMPAIGNS', enabled: true },
    ],
  },
];

function hashDevPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run development seed script in production.');
  }

  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description, scope: perm.scope },
      create: perm,
    });
  }

  // Platform Super Admin system role
  let superAdminRole = await prisma.role.findFirst({
    where: { tenantId: null, code: 'PLATFORM_SUPER_ADMIN' },
  });
  if (!superAdminRole) {
    superAdminRole = await prisma.role.create({
      data: {
        tenantId: null,
        code: 'PLATFORM_SUPER_ADMIN',
        name: 'Platform Super Admin',
        description: 'Full access to PIVEXA Master Admin',
        scope: RoleScope.PLATFORM,
        isSystem: true,
      },
    });
  }

  const platformPerms = await prisma.permission.findMany({
    where: { scope: RoleScope.PLATFORM },
  });
  for (const perm of platformPerms) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: superAdminRole.id, permissionId: perm.id } },
      update: {},
      create: { roleId: superAdminRole.id, permissionId: perm.id },
    });
  }

  // Seed configurable plans
  for (const planDef of SAMPLE_PLANS) {
    const { features, ...planData } = planDef;
    const plan = await prisma.plan.upsert({
      where: { code: planData.code },
      update: planData,
      create: planData,
    });

    for (const feat of features) {
      await prisma.planFeature.upsert({
        where: { planId_featureKey: { planId: plan.id, featureKey: feat.featureKey } },
        update: { enabled: feat.enabled, limitValue: feat.limitValue ?? null },
        create: {
          planId: plan.id,
          featureKey: feat.featureKey,
          enabled: feat.enabled,
          limitValue: feat.limitValue ?? null,
        },
      });
    }
  }

  // Seed Master Admin user (local dev only)
  const adminEmail = process.env.SEED_MASTER_ADMIN_EMAIL || 'admin@pivexa.local';
  const adminPassword = process.env.SEED_MASTER_ADMIN_PASSWORD || 'ChangeMeInDev!123';
  const adminUser = await prisma.platformUser.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      fullName: 'PIVEXA Master Admin',
      passwordHash: hashDevPassword(adminPassword),
      isPlatformAdmin: true,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.platformUserRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: adminUser.id, roleId: superAdminRole.id },
  });

  console.warn(`Seed complete. Master Admin: ${adminEmail}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
