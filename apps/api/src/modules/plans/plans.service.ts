import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActorType, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { slugify } from '../../common/utils/crypto.util';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CreatePlanDto, UpdatePlanDto } from './dto/plans.dto';

const LIVE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.TRIAL,
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.RENEWAL_DUE,
  SubscriptionStatus.PAYMENT_PENDING,
  SubscriptionStatus.GRACE_PERIOD,
  SubscriptionStatus.PAST_DUE,
];

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listPublicPlans() {
    return this.prisma.plan.findMany({
      where: { isActive: true, isPublic: true, deletedAt: null },
      include: { features: { orderBy: { featureKey: 'asc' } } },
      orderBy: [{ sortOrder: 'asc' }, { monthlyPrice: 'asc' }],
    });
  }

  async listAllPlans() {
    return this.prisma.plan.findMany({
      where: { deletedAt: null },
      include: {
        features: { orderBy: { featureKey: 'asc' } },
        _count: { select: { subscriptions: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async getPlanById(id: string) {
    const plan = await this.prisma.plan.findFirst({
      where: { id, deletedAt: null },
      include: {
        features: { orderBy: { featureKey: 'asc' } },
        _count: { select: { subscriptions: true } },
      },
    });
    if (!plan) {
      throw new NotFoundException({ code: 'PLAN_NOT_FOUND', message: 'Subscription plan not found.' });
    }
    return plan;
  }

  async createPlan(actorId: string, dto: CreatePlanDto) {
    const code = slugify(dto.code);
    const existing = await this.prisma.plan.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException({
        code: 'PLAN_CODE_EXISTS',
        message: `A subscription plan with code "${code}" already exists.`,
      });
    }

    const plan = await this.prisma.$transaction(async (tx) => {
      const created = await tx.plan.create({
        data: {
          code,
          name: dto.name.trim(),
          description: dto.description?.trim(),
          monthlyPrice: dto.monthlyPrice,
          annualPrice: dto.annualPrice,
          currency: (dto.currency || 'INR').toUpperCase(),
          trialDays: dto.trialDays,
          maxProducts: dto.maxProducts,
          maxStaff: dto.maxStaff,
          maxOrdersPerMonth: dto.maxOrdersPerMonth,
          maxStorageMb: dto.maxStorageMb,
          isActive: dto.isActive ?? true,
          isPublic: dto.isPublic ?? true,
          allowUpgrade: dto.allowUpgrade ?? true,
          allowDowngrade: dto.allowDowngrade ?? true,
          sortOrder: dto.sortOrder ?? 0,
        },
      });

      if (dto.features && dto.features.length > 0) {
        await tx.planFeature.createMany({
          data: dto.features.map((f) => ({
            planId: created.id,
            featureKey: f.featureKey.trim().toUpperCase(),
            enabled: f.enabled,
            limitValue: f.limitValue ?? null,
          })),
        });
      }

      return tx.plan.findUnique({
        where: { id: created.id },
        include: { features: { orderBy: { featureKey: 'asc' } } },
      });
    });

    await this.auditLogs.record({
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'PLAN_CREATED',
      resourceType: 'Plan',
      resourceId: plan?.id ?? null,
      afterJson: { code, name: dto.name, monthlyPrice: dto.monthlyPrice, annualPrice: dto.annualPrice },
    });

    return plan;
  }

  async updatePlan(actorId: string, id: string, dto: UpdatePlanDto) {
    const existing = await this.prisma.plan.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new NotFoundException({ code: 'PLAN_NOT_FOUND', message: 'Subscription plan not found.' });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.plan.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
          ...(dto.monthlyPrice !== undefined ? { monthlyPrice: dto.monthlyPrice } : {}),
          ...(dto.annualPrice !== undefined ? { annualPrice: dto.annualPrice } : {}),
          ...(dto.trialDays !== undefined ? { trialDays: dto.trialDays } : {}),
          ...(dto.maxProducts !== undefined ? { maxProducts: dto.maxProducts } : {}),
          ...(dto.maxStaff !== undefined ? { maxStaff: dto.maxStaff } : {}),
          ...(dto.maxOrdersPerMonth !== undefined ? { maxOrdersPerMonth: dto.maxOrdersPerMonth } : {}),
          ...(dto.maxStorageMb !== undefined ? { maxStorageMb: dto.maxStorageMb } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
          ...(dto.allowUpgrade !== undefined ? { allowUpgrade: dto.allowUpgrade } : {}),
          ...(dto.allowDowngrade !== undefined ? { allowDowngrade: dto.allowDowngrade } : {}),
          ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        },
      });

      if (dto.features !== undefined) {
        await tx.planFeature.deleteMany({ where: { planId: id } });
        if (dto.features.length > 0) {
          await tx.planFeature.createMany({
            data: dto.features.map((f) => ({
              planId: id,
              featureKey: f.featureKey.trim().toUpperCase(),
              enabled: f.enabled,
              limitValue: f.limitValue ?? null,
            })),
          });
        }
      }

      return tx.plan.findUnique({
        where: { id },
        include: { features: { orderBy: { featureKey: 'asc' } } },
      });
    });

    await this.auditLogs.record({
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'PLAN_UPDATED',
      resourceType: 'Plan',
      resourceId: id,
      beforeJson: { name: existing.name, monthlyPrice: existing.monthlyPrice.toString() },
      afterJson: { name: updated?.name, monthlyPrice: updated?.monthlyPrice.toString() },
    });

    return updated;
  }

  async setPlanActive(actorId: string, id: string, isActive: boolean) {
    const existing = await this.prisma.plan.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new NotFoundException({ code: 'PLAN_NOT_FOUND', message: 'Subscription plan not found.' });
    }

    const updated = await this.prisma.plan.update({
      where: { id },
      data: { isActive },
      include: { features: true },
    });

    await this.auditLogs.record({
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: isActive ? 'PLAN_ACTIVATED' : 'PLAN_DEACTIVATED',
      resourceType: 'Plan',
      resourceId: id,
    });

    return updated;
  }

  async deleteEligiblePlan(actorId: string, id: string) {
    const existing = await this.prisma.plan.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new NotFoundException({ code: 'PLAN_NOT_FOUND', message: 'Subscription plan not found.' });
    }

    const activeSubs = await this.prisma.subscription.count({
      where: {
        planId: id,
        status: { in: LIVE_SUBSCRIPTION_STATUSES },
      },
    });
    if (activeSubs > 0) {
      throw new ConflictException({
        code: 'PLAN_IN_USE',
        message: `Cannot delete plan with ${activeSubs} active/trial/grace subscription(s). Deactivate it instead.`,
      });
    }

    await this.prisma.plan.update({
      where: { id },
      data: { isActive: false, isPublic: false, deletedAt: new Date() },
    });

    await this.auditLogs.record({
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'PLAN_DELETED',
      resourceType: 'Plan',
      resourceId: id,
      beforeJson: { code: existing.code, name: existing.name },
    });

    return { deleted: true };
  }
}
