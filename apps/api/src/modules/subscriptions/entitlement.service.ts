import { ForbiddenException, Injectable } from '@nestjs/common';
import { SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { QuotaResource } from '../../common/decorators/entitlement.decorators';

const ENTITLED_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.TRIAL,
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.RENEWAL_DUE,
  SubscriptionStatus.GRACE_PERIOD,
];

@Injectable()
export class EntitlementService {
  constructor(private readonly prisma: PrismaService) {}

  async getActiveEntitlement(tenantId: string) {
    const subscription = await this.prisma.subscription.findFirst({
      where: {
        tenantId,
        status: { in: ENTITLED_SUBSCRIPTION_STATUSES },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        plan: {
          include: { features: true },
        },
      },
    });

    if (!subscription) {
      throw new ForbiddenException({
        code: 'NO_ACTIVE_SUBSCRIPTION',
        message: 'An active subscription is required to perform this action.',
      });
    }

    return subscription;
  }

  async assertFeatureEnabled(tenantId: string, featureKey: string): Promise<void> {
    const subscription = await this.getActiveEntitlement(tenantId);
    const normalizedKey = featureKey.trim().toUpperCase();
    const feature = subscription.plan.features.find((f) => f.featureKey === normalizedKey);

    if (!feature || !feature.enabled) {
      throw new ForbiddenException({
        code: 'PLAN_FEATURE_NOT_ENABLED',
        message: `Feature "${normalizedKey}" is not included in your current "${subscription.plan.name}" plan.`,
      });
    }
  }

  async assertQuotaAvailable(
    tenantId: string,
    resource: QuotaResource,
    increment = 1,
  ): Promise<void> {
    const subscription = await this.getActiveEntitlement(tenantId);
    const plan = subscription.plan;

    if (resource === 'products') {
      const count = await this.prisma.product.count({
        where: { tenantId, deletedAt: null },
      });
      if (count + increment > plan.maxProducts) {
        throw new ForbiddenException({
          code: 'PLAN_LIMIT_EXCEEDED',
          message: `Product limit (${plan.maxProducts}) reached for your "${plan.name}" plan. Upgrade to add more products.`,
        });
      }
      return;
    }

    if (resource === 'staff') {
      const count = await this.prisma.tenantMembership.count({
        where: { tenantId, status: { in: ['ACTIVE', 'INVITED'] } },
      });
      if (count + increment > plan.maxStaff) {
        throw new ForbiddenException({
          code: 'PLAN_LIMIT_EXCEEDED',
          message: `Staff limit (${plan.maxStaff}) reached for your "${plan.name}" plan. Upgrade to invite more staff.`,
        });
      }
      return;
    }

    if (resource === 'orders') {
      const startOfMonth = new Date();
      startOfMonth.setUTCDate(1);
      startOfMonth.setUTCHours(0, 0, 0, 0);
      const count = await this.prisma.order.count({
        where: { tenantId, createdAt: { gte: startOfMonth } },
      });
      if (count + increment > plan.maxOrdersPerMonth) {
        throw new ForbiddenException({
          code: 'PLAN_LIMIT_EXCEEDED',
          message: `Monthly order limit (${plan.maxOrdersPerMonth}) reached for your "${plan.name}" plan.`,
        });
      }
      return;
    }

    if (resource === 'storage') {
      const agg = await this.prisma.fileAsset.aggregate({
        where: { tenantId },
        _sum: { sizeBytes: true },
      });
      const usedMb = (agg._sum.sizeBytes ?? 0) / (1024 * 1024);
      if (usedMb + increment > plan.maxStorageMb) {
        throw new ForbiddenException({
          code: 'PLAN_LIMIT_EXCEEDED',
          message: `Storage limit (${plan.maxStorageMb} MB) reached for your "${plan.name}" plan.`,
        });
      }
    }
  }

  async getUsageSummary(tenantId: string) {
    const startOfMonth = new Date();
    startOfMonth.setUTCDate(1);
    startOfMonth.setUTCHours(0, 0, 0, 0);

    const [productsCount, staffCount, ordersThisMonth, storageAgg] = await Promise.all([
      this.prisma.product.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.tenantMembership.count({
        where: { tenantId, status: { in: ['ACTIVE', 'INVITED'] } },
      }),
      this.prisma.order.count({ where: { tenantId, createdAt: { gte: startOfMonth } } }),
      this.prisma.fileAsset.aggregate({
        where: { tenantId },
        _sum: { sizeBytes: true },
      }),
    ]);

    return {
      productsCount,
      staffCount,
      ordersThisMonth,
      storageUsedMb: Number(((storageAgg._sum.sizeBytes ?? 0) / (1024 * 1024)).toFixed(2)),
    };
  }
}
