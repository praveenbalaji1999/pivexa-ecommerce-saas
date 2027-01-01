import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ActorType,
  BillingCycle,
  DomainType,
  PaymentConnectionMode,
  PaymentProvider,
  Prisma,
  RoleScope,
  SubscriptionStatus,
  TenantStatus,
  VerificationTokenType,
} from '@prisma/client';
import { INDUSTRY_STARTER_CATEGORIES } from '@pivexa/api-contracts';
import { PrismaService } from '../../database/prisma.service';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import {
  generateSecureToken,
  hashPassword,
  sha256Hex,
  slugify,
} from '../../common/utils/crypto.util';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthService, RequestMeta } from '../auth/auth.service';
import {
  ChangeTenantStatusDto,
  ListTenantsQueryDto,
  RegisterTenantDto,
  StartImpersonationDto,
  UpdateOnboardingDto,
  UpdateTenantDto,
} from './dto/tenants.dto';

const DEFAULT_TENANT_ROLES: Array<{ code: string; name: string; permissions: string[] }> = [
  {
    code: 'STORE_OWNER',
    name: 'Store Owner',
    permissions: [], // Granted tenant:* via ownership + role code
  },
  {
    code: 'STORE_MANAGER',
    name: 'Store Manager',
    permissions: [
      'tenant:dashboard:read',
      'tenant:settings:manage',
      'tenant:categories:read',
      'tenant:categories:write',
      'tenant:products:read',
      'tenant:products:write',
      'tenant:inventory:read',
      'tenant:inventory:write',
      'tenant:orders:read',
      'tenant:orders:write',
      'tenant:customers:read',
      'tenant:coupons:manage',
      'tenant:reviews:moderate',
      'tenant:reports:read',
      'tenant:qr:manage',
    ],
  },
  {
    code: 'INVENTORY_MANAGER',
    name: 'Inventory Manager',
    permissions: [
      'tenant:dashboard:read',
      'tenant:categories:read',
      'tenant:products:read',
      'tenant:products:write',
      'tenant:inventory:read',
      'tenant:inventory:write',
      'tenant:qr:manage',
    ],
  },
  {
    code: 'ORDER_MANAGER',
    name: 'Order Manager',
    permissions: [
      'tenant:dashboard:read',
      'tenant:orders:read',
      'tenant:orders:write',
      'tenant:customers:read',
    ],
  },
  {
    code: 'SALES_MANAGER',
    name: 'Sales Manager',
    permissions: [
      'tenant:dashboard:read',
      'tenant:products:read',
      'tenant:orders:read',
      'tenant:customers:read',
      'tenant:coupons:manage',
      'tenant:reports:read',
      'tenant:marketing:manage',
    ],
  },
  {
    code: 'CUSTOMER_SUPPORT',
    name: 'Customer Support',
    permissions: [
      'tenant:dashboard:read',
      'tenant:orders:read',
      'tenant:customers:read',
      'tenant:reviews:moderate',
    ],
  },
];

@Injectable()
export class TenantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly authService: AuthService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async registerTenant(dto: RegisterTenantDto, meta: RequestMeta, createdByAdminId?: string) {
    const email = dto.email.trim().toLowerCase();
    const existingUser = await this.prisma.platformUser.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'An account with this email already exists.',
      });
    }

    const baseSlug = slugify(dto.preferredSlug || dto.businessName);
    const slug = await this.allocateUniqueSlug(baseSlug);
    const baseDomain = this.configService.get<string>('platformBaseDomain', 'pivexa.local');
    const subdomain = `${slug}.${baseDomain}`;

    const rawVerifyToken = generateSecureToken(32);
    const verifyTokenHash = sha256Hex(rawVerifyToken);

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.platformUser.create({
        data: {
          email,
          fullName: dto.ownerName.trim(),
          phone: dto.phone.trim(),
          passwordHash: hashPassword(dto.password),
          isPlatformAdmin: false,
        },
      });

      // Find default active trial plan if configured
      const trialPlan = await tx.plan.findFirst({
        where: { isActive: true, deletedAt: null },
        orderBy: [{ monthlyPrice: 'asc' }, { sortOrder: 'asc' }],
      });

      const initialStatus = trialPlan ? TenantStatus.TRIAL : TenantStatus.PENDING;

      const tenant = await tx.tenant.create({
        data: {
          businessName: dto.businessName.trim(),
          slug,
          businessCategory: dto.businessCategory.trim(),
          email,
          phone: dto.phone.trim(),
          addressLine1: dto.addressLine1.trim(),
          addressLine2: dto.addressLine2?.trim(),
          city: dto.city.trim(),
          state: dto.state.trim(),
          country: dto.country.trim(),
          postalCode: dto.postalCode?.trim(),
          status: initialStatus,
          onboardingStep: 1,
          approvedAt: createdByAdminId ? new Date() : null,
        },
      });

      const domain = await tx.tenantDomain.create({
        data: {
          tenantId: tenant.id,
          domain: subdomain,
          type: DomainType.SUBDOMAIN,
          isPrimary: true,
          verifiedAt: new Date(),
        },
      });

      await tx.storeSetting.create({
        data: {
          tenantId: tenant.id,
          storeName: dto.businessName.trim(),
          supportEmail: email,
          supportPhone: dto.phone.trim(),
          seoTitle: dto.businessName.trim(),
        },
      });

      // Enable Cash on Delivery (COD) by default so newly onboarded stores can accept orders immediately
      await tx.tenantPaymentConnection.create({
        data: {
          tenantId: tenant.id,
          provider: PaymentProvider.COD,
          mode: PaymentConnectionMode.TENANT_DIRECT,
          isEnabled: true,
          isTestMode: false,
          verifiedAt: new Date(),
        },
      });

      // Seed relevant starter store categories based on the selected business industry
      const starterCategories = INDUSTRY_STARTER_CATEGORIES[dto.businessCategory.trim()] || [
        'Featured',
        'New Arrivals',
        'Best Sellers',
      ];
      for (let i = 0; i < starterCategories.length; i++) {
        const catName = starterCategories[i];
        await tx.category.create({
          data: {
            tenantId: tenant.id,
            name: catName,
            slug: slugify(catName) || `category-${i + 1}`,
            isActive: true,
            sortOrder: i + 1,
          },
        });
      }

      // Create default tenant roles and bind permissions
      const tenantPerms = await tx.permission.findMany({ where: { scope: RoleScope.TENANT } });
      const permByCode = new Map(tenantPerms.map((p) => [p.code, p.id]));

      let ownerRoleId: string | undefined;
      for (const roleDef of DEFAULT_TENANT_ROLES) {
        const role = await tx.role.create({
          data: {
            tenantId: tenant.id,
            code: roleDef.code,
            name: roleDef.name,
            scope: RoleScope.TENANT,
            isSystem: true,
          },
        });
        if (roleDef.code === 'STORE_OWNER') {
          ownerRoleId = role.id;
        }
        const permissionIds = roleDef.permissions
          .map((code) => permByCode.get(code))
          .filter((id): id is string => Boolean(id));
        if (permissionIds.length > 0) {
          await tx.rolePermission.createMany({
            data: permissionIds.map((permissionId) => ({ roleId: role.id, permissionId })),
            skipDuplicates: true,
          });
        }
      }

      const membership = await tx.tenantMembership.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          isOwner: true,
          status: 'ACTIVE',
        },
      });

      if (ownerRoleId) {
        await tx.membershipRole.create({
          data: {
            tenantId: tenant.id,
            membershipId: membership.id,
            roleId: ownerRoleId,
          },
        });
      }

      let subscription = null;
      if (trialPlan) {
        const now = new Date();
        const trialDays = Math.max(trialPlan.trialDays, 1);
        const trialEnd = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);
        subscription = await tx.subscription.create({
          data: {
            tenantId: tenant.id,
            planId: trialPlan.id,
            billingCycle: BillingCycle.MONTHLY,
            status: SubscriptionStatus.TRIAL,
            startDate: now,
            currentPeriodStart: now,
            currentPeriodEnd: trialEnd,
            trialEndsAt: trialEnd,
            renewalDate: trialEnd,
          },
        });
      }

      await tx.verificationToken.create({
        data: {
          platformUserId: user.id,
          tenantId: tenant.id,
          type: VerificationTokenType.EMAIL_VERIFY,
          tokenHash: verifyTokenHash,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });

      return { user, tenant, domain, subscription };
    });

    const tokens = await this.authService.issueSessionTokens({
      userId: created.user.id,
      email: created.user.email,
      isPlatformAdmin: false,
      tenantId: created.tenant.id,
      meta,
    });

    await this.auditLogs.record({
      tenantId: created.tenant.id,
      actorType: createdByAdminId ? ActorType.PLATFORM_USER : ActorType.PLATFORM_USER,
      actorId: createdByAdminId ?? created.user.id,
      action: 'TENANT_REGISTERED',
      resourceType: 'Tenant',
      resourceId: created.tenant.id,
      afterJson: {
        businessName: created.tenant.businessName,
        slug: created.tenant.slug,
        status: created.tenant.status,
      },
      ...meta,
    });

    const isDev = this.configService.get<string>('nodeEnv') === 'development';
    return {
      tenant: created.tenant,
      primaryDomain: created.domain.domain,
      subscription: created.subscription,
      owner: {
        id: created.user.id,
        email: created.user.email,
        fullName: created.user.fullName,
      },
      tokens,
      ...(isDev ? { devEmailVerifyToken: rawVerifyToken } : {}),
    };
  }

  async listTenants(query: ListTenantsQueryDto) {
    const where: Prisma.TenantWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { businessName: { contains: query.search, mode: 'insensitive' } },
              { slug: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.tenant.findMany({
        where,
        include: {
          domains: { where: { isPrimary: true }, take: 1 },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { plan: { select: { id: true, code: true, name: true } } },
          },
        },
        orderBy: { createdAt: query.sortOrder },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.tenant.count({ where }),
    ]);

    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async getTenantProfile(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        domains: true,
        storeSetting: true,
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: { plan: { include: { features: true } } },
        },
        _count: {
          select: {
            products: true,
            orders: true,
            customers: true,
            memberships: true,
          },
        },
      },
    });

    if (!tenant) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Tenant not found.' });
    }
    return tenant;
  }

  async updateTenant(tenantId: string, actorId: string, dto: UpdateTenantDto, meta: RequestMeta) {
    const existing = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Tenant not found.' });
    }

    const updated = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        ...(dto.businessName !== undefined ? { businessName: dto.businessName.trim() } : {}),
        ...(dto.businessCategory !== undefined
          ? { businessCategory: dto.businessCategory.trim() }
          : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.addressLine1 !== undefined ? { addressLine1: dto.addressLine1.trim() } : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
        ...(dto.state !== undefined ? { state: dto.state.trim() } : {}),
        ...(dto.country !== undefined ? { country: dto.country.trim() } : {}),
      },
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_UPDATED',
      resourceType: 'Tenant',
      resourceId: tenantId,
      beforeJson: { businessName: existing.businessName, email: existing.email },
      afterJson: { businessName: updated.businessName, email: updated.email },
      ...meta,
    });

    return updated;
  }

  async transitionStatus(
    tenantId: string,
    targetStatus: TenantStatus,
    actorId: string,
    dto: ChangeTenantStatusDto,
    meta: RequestMeta,
  ) {
    const existing = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Tenant not found.' });
    }

    if (
      (targetStatus === TenantStatus.SUSPENDED || targetStatus === TenantStatus.BLOCKED) &&
      (!dto.reason || dto.reason.trim().length < 5)
    ) {
      throw new BadRequestException({
        code: 'REASON_REQUIRED',
        message: 'A reason (at least 5 characters) is required when suspending or blocking a tenant.',
      });
    }

    const updated = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        status: targetStatus,
        ...(targetStatus === TenantStatus.ACTIVE
          ? { approvedAt: existing.approvedAt ?? new Date(), suspendedAt: null, suspensionReason: null }
          : {}),
        ...(targetStatus === TenantStatus.SUSPENDED || targetStatus === TenantStatus.BLOCKED
          ? { suspendedAt: new Date(), suspensionReason: dto.reason?.trim() }
          : {}),
      },
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: `TENANT_STATUS_${targetStatus}`,
      resourceType: 'Tenant',
      resourceId: tenantId,
      beforeJson: { status: existing.status },
      afterJson: { status: targetStatus, reason: dto.reason ?? null },
      ...meta,
    });

    return updated;
  }

  async updateOnboarding(tenantId: string, dto: UpdateOnboardingDto) {
    return this.prisma.tenant.update({
      where: { id: tenantId },
      data: { onboardingStep: dto.onboardingStep },
      select: { id: true, slug: true, onboardingStep: true, status: true },
    });
  }

  /**
   * Audited Support Impersonation:
   * Requires explicit permission (`platform:support:impersonate`), mandatory reason,
   * bounded expiry (<= 30 minutes), DB session record, and immutable AuditLog entry.
   */
  async startSupportImpersonation(
    adminUserId: string,
    adminEmail: string,
    targetTenantId: string,
    dto: StartImpersonationDto,
    meta: RequestMeta,
  ) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: targetTenantId },
      select: { id: true, slug: true, businessName: true, status: true },
    });
    if (!tenant) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Tenant not found.' });
    }

    const durationMinutes = Math.min(Math.max(dto.durationMinutes ?? 15, 5), 30);
    const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000);

    const impSession = await this.prisma.supportImpersonationSession.create({
      data: {
        adminUserId,
        targetTenantId,
        reason: dto.reason.trim(),
        expiresAt,
      },
    });

    const tokens = await this.authService.issueSessionTokens({
      userId: adminUserId,
      email: adminEmail,
      isPlatformAdmin: false,
      tenantId: targetTenantId,
      impersonatedById: adminUserId,
      impersonationSessionId: impSession.id,
      meta,
    });

    await this.auditLogs.record({
      tenantId: targetTenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId: adminUserId,
      impersonatedById: adminUserId,
      action: 'SUPPORT_IMPERSONATION_STARTED',
      resourceType: 'SupportImpersonationSession',
      resourceId: impSession.id,
      afterJson: {
        targetTenantId,
        reason: impSession.reason,
        expiresAt: impSession.expiresAt.toISOString(),
      },
      ...meta,
    });

    return {
      impersonationSessionId: impSession.id,
      tenant,
      expiresAt: impSession.expiresAt,
      tokens,
    };
  }

  async endSupportImpersonation(adminUserId: string, sessionId: string, meta: RequestMeta) {
    const imp = await this.prisma.supportImpersonationSession.findUnique({
      where: { id: sessionId },
    });
    if (!imp || imp.adminUserId !== adminUserId) {
      throw new NotFoundException({
        code: 'IMPERSONATION_SESSION_NOT_FOUND',
        message: 'Impersonation session not found.',
      });
    }

    const ended = await this.prisma.supportImpersonationSession.update({
      where: { id: sessionId },
      data: { endedAt: new Date() },
    });

    await this.auditLogs.record({
      tenantId: imp.targetTenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId: adminUserId,
      impersonatedById: adminUserId,
      action: 'SUPPORT_IMPERSONATION_ENDED',
      resourceType: 'SupportImpersonationSession',
      resourceId: sessionId,
      ...meta,
    });

    return { ended: true, endedAt: ended.endedAt };
  }

  private async allocateUniqueSlug(base: string): Promise<string> {
    const exists = await this.prisma.tenant.findUnique({ where: { slug: base } });
    if (!exists) {
      return base;
    }
    for (let i = 1; i <= 50; i += 1) {
      const candidate = `${base}-${i}`;
      const taken = await this.prisma.tenant.findUnique({ where: { slug: candidate } });
      if (!taken) {
        return candidate;
      }
    }
    return `${base}-${generateSecureToken(3)}`;
  }
}
