import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ActorType,
  BillingCycle,
  InvoiceStatus,
  Prisma,
  SubscriptionStatus,
  TenantStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EntitlementService } from './entitlement.service';
import {
  AssignSubscriptionDto,
  CancelSubscriptionDto,
  ChangePlanDto,
  ListSubscriptionsQueryDto,
} from './dto/subscriptions.dto';

const GRACE_PERIOD_DAYS = 7;

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly entitlementService: EntitlementService,
  ) {}

  async listAllSubscriptions(query: ListSubscriptionsQueryDto) {
    const where: Prisma.SubscriptionWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.planId ? { planId: query.planId } : {}),
      ...(query.search
        ? {
            tenant: {
              OR: [
                { businessName: { contains: query.search, mode: 'insensitive' } },
                { slug: { contains: query.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.subscription.findMany({
        where,
        include: {
          tenant: { select: { id: true, businessName: true, slug: true, status: true } },
          plan: { select: { id: true, code: true, name: true, monthlyPrice: true, annualPrice: true, currency: true } },
        },
        orderBy: { createdAt: query.sortOrder },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.subscription.count({ where }),
    ]);

    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async getCurrentSubscription(tenantId: string) {
    const [subscription, usage] = await Promise.all([
      this.prisma.subscription.findFirst({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        include: {
          plan: { include: { features: { orderBy: { featureKey: 'asc' } } } },
        },
      }),
      this.entitlementService.getUsageSummary(tenantId),
    ]);

    return {
      subscription,
      usage,
    };
  }

  async getTenantHistory(tenantId: string) {
    return this.prisma.subscription.findMany({
      where: { tenantId },
      include: {
        plan: { select: { id: true, code: true, name: true, monthlyPrice: true, annualPrice: true, currency: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async assignPlanByAdmin(actorId: string, dto: AssignSubscriptionDto) {
    const [tenant, plan] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { id: dto.tenantId } }),
      this.prisma.plan.findFirst({ where: { id: dto.planId, isActive: true, deletedAt: null } }),
    ]);

    if (!tenant) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Tenant not found.' });
    }
    if (!plan) {
      throw new NotFoundException({ code: 'PLAN_NOT_FOUND', message: 'Active subscription plan not found.' });
    }

    const now = new Date();
    const trialDays = dto.trialDays ?? (dto.activateImmediately ? 0 : plan.trialDays);
    const isTrial = trialDays > 0 && !dto.activateImmediately;
    const periodEnd = isTrial
      ? this.addDays(now, trialDays)
      : this.addBillingPeriod(now, dto.billingCycle);

    const status = isTrial ? SubscriptionStatus.TRIAL : SubscriptionStatus.ACTIVE;
    const tenantStatus = isTrial ? TenantStatus.TRIAL : TenantStatus.ACTIVE;

    const created = await this.prisma.$transaction(async (tx) => {
      // Mark prior open subscriptions as cancelled/superseded
      await tx.subscription.updateMany({
        where: {
          tenantId: tenant.id,
          status: {
            in: [
              SubscriptionStatus.TRIAL,
              SubscriptionStatus.ACTIVE,
              SubscriptionStatus.RENEWAL_DUE,
              SubscriptionStatus.PAYMENT_PENDING,
              SubscriptionStatus.GRACE_PERIOD,
              SubscriptionStatus.PAST_DUE,
            ],
          },
        },
        data: { status: SubscriptionStatus.CANCELLED, cancelledAt: now },
      });

      const sub = await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          billingCycle: dto.billingCycle,
          status,
          startDate: now,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          trialEndsAt: isTrial ? periodEnd : null,
          renewalDate: periodEnd,
          autoRenew: true,
        },
        include: { plan: true },
      });

      await tx.tenant.update({
        where: { id: tenant.id },
        data: { status: tenantStatus, suspendedAt: null, suspensionReason: null },
      });

      return sub;
    });

    await this.auditLogs.record({
      tenantId: tenant.id,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'SUBSCRIPTION_ASSIGNED',
      resourceType: 'Subscription',
      resourceId: created.id,
      afterJson: {
        planCode: plan.code,
        billingCycle: dto.billingCycle,
        status: created.status,
      },
    });

    return created;
  }

  async changePlan(tenantId: string, actorId: string, dto: ChangePlanDto) {
    const [currentSub, targetPlan] = await Promise.all([
      this.prisma.subscription.findFirst({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        include: { plan: true },
      }),
      this.prisma.plan.findFirst({
        where: { id: dto.planId, isActive: true, deletedAt: null },
      }),
    ]);

    if (!targetPlan) {
      throw new NotFoundException({ code: 'PLAN_NOT_FOUND', message: 'Requested plan is not available.' });
    }

    if (currentSub) {
      const currentPrice = Number(currentSub.plan.monthlyPrice);
      const targetPrice = Number(targetPlan.monthlyPrice);
      if (targetPrice > currentPrice && !currentSub.plan.allowUpgrade) {
        throw new BadRequestException({
          code: 'UPGRADE_NOT_ALLOWED',
          message: 'Upgrading from your current plan is disabled. Contact PIVEXA support.',
        });
      }
      if (targetPrice < currentPrice && !currentSub.plan.allowDowngrade) {
        throw new BadRequestException({
          code: 'DOWNGRADE_NOT_ALLOWED',
          message: 'Downgrading from your current plan is disabled. Contact PIVEXA support.',
        });
      }
    }

    const amount =
      dto.billingCycle === BillingCycle.ANNUAL
        ? Number(targetPlan.annualPrice)
        : Number(targetPlan.monthlyPrice);
    const now = new Date();
    const periodEnd = this.addBillingPeriod(now, dto.billingCycle);
    const requiresPayment = amount > 0;

    const result = await this.prisma.$transaction(async (tx) => {
      if (currentSub && !requiresPayment) {
        await tx.subscription.update({
          where: { id: currentSub.id },
          data: { status: SubscriptionStatus.CANCELLED, cancelledAt: now },
        });
      }

      const sub = await tx.subscription.create({
        data: {
          tenantId,
          planId: targetPlan.id,
          billingCycle: dto.billingCycle,
          status: requiresPayment ? SubscriptionStatus.PAYMENT_PENDING : SubscriptionStatus.ACTIVE,
          startDate: now,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          renewalDate: periodEnd,
          autoRenew: true,
        },
        include: { plan: true },
      });

      let invoice = null;
      if (requiresPayment) {
        invoice = await tx.subscriptionInvoice.create({
          data: {
            tenantId,
            subscriptionId: sub.id,
            invoiceNumber: this.generateInvoiceNumber(),
            subtotal: amount,
            taxAmount: 0,
            totalAmount: amount,
            currency: targetPlan.currency,
            status: InvoiceStatus.OPEN,
            dueDate: this.addDays(now, 3),
          },
        });
      } else {
        await tx.tenant.update({
          where: { id: tenantId },
          data: { status: TenantStatus.ACTIVE, suspendedAt: null, suspensionReason: null },
        });
      }

      return { subscription: sub, invoice };
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'SUBSCRIPTION_PLAN_CHANGED',
      resourceType: 'Subscription',
      resourceId: result.subscription.id,
      afterJson: {
        targetPlan: targetPlan.code,
        billingCycle: dto.billingCycle,
        requiresPayment,
      },
    });

    return result;
  }

  async cancelSubscription(tenantId: string, actorId: string, dto: CancelSubscriptionDto) {
    const sub = await this.prisma.subscription.findFirst({
      where: {
        tenantId,
        status: {
          in: [
            SubscriptionStatus.TRIAL,
            SubscriptionStatus.ACTIVE,
            SubscriptionStatus.RENEWAL_DUE,
            SubscriptionStatus.GRACE_PERIOD,
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!sub) {
      throw new NotFoundException({
        code: 'NO_ACTIVE_SUBSCRIPTION',
        message: 'No active subscription found to cancel.',
      });
    }

    const cancelAtPeriodEnd = dto.cancelAtPeriodEnd ?? true;
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextSub = await tx.subscription.update({
        where: { id: sub.id },
        data: cancelAtPeriodEnd
          ? { cancelAtPeriodEnd: true, autoRenew: false }
          : {
              cancelAtPeriodEnd: false,
              autoRenew: false,
              status: SubscriptionStatus.CANCELLED,
              cancelledAt: now,
            },
      });

      if (!cancelAtPeriodEnd) {
        await tx.tenant.update({
          where: { id: tenantId },
          data: { status: TenantStatus.EXPIRED },
        });
      }

      return nextSub;
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'SUBSCRIPTION_CANCELLED',
      resourceType: 'Subscription',
      resourceId: sub.id,
      afterJson: { cancelAtPeriodEnd, status: updated.status },
    });

    return updated;
  }

  /**
   * Deterministic lifecycle processor (invoked by cron/worker or Master Admin sweep):
   * 1. Ending TRIAL past `trialEndsAt` -> EXPIRED (+ Tenant EXPIRED)
   * 2. ACTIVE with `cancelAtPeriodEnd` past `currentPeriodEnd` -> CANCELLED (+ Tenant EXPIRED)
   * 3. ACTIVE past `currentPeriodEnd` -> GRACE_PERIOD (+7 days, Tenant GRACE_PERIOD)
   * 4. GRACE_PERIOD / PAYMENT_FAILED past `graceEndsAt` -> SUSPENDED (+ Tenant SUSPENDED)
   */
  async runLifecycleSweep(now = new Date()) {
    const expiredTrials = await this.prisma.subscription.findMany({
      where: {
        status: SubscriptionStatus.TRIAL,
        currentPeriodEnd: { lt: now },
      },
    });

    for (const sub of expiredTrials) {
      await this.prisma.$transaction([
        this.prisma.subscription.update({
          where: { id: sub.id },
          data: { status: SubscriptionStatus.EXPIRED },
        }),
        this.prisma.tenant.update({
          where: { id: sub.tenantId },
          data: { status: TenantStatus.EXPIRED },
        }),
      ]);
    }

    const endingActive = await this.prisma.subscription.findMany({
      where: {
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.RENEWAL_DUE] },
        currentPeriodEnd: { lt: now },
      },
    });

    let movedToGrace = 0;
    let finalizedCancellations = 0;

    for (const sub of endingActive) {
      if (sub.cancelAtPeriodEnd || !sub.autoRenew) {
        await this.prisma.$transaction([
          this.prisma.subscription.update({
            where: { id: sub.id },
            data: { status: SubscriptionStatus.CANCELLED, cancelledAt: now },
          }),
          this.prisma.tenant.update({
            where: { id: sub.tenantId },
            data: { status: TenantStatus.EXPIRED },
          }),
        ]);
        finalizedCancellations += 1;
      } else {
        const graceEndsAt = this.addDays(now, GRACE_PERIOD_DAYS);
        await this.prisma.$transaction([
          this.prisma.subscription.update({
            where: { id: sub.id },
            data: { status: SubscriptionStatus.GRACE_PERIOD, graceEndsAt },
          }),
          this.prisma.tenant.update({
            where: { id: sub.tenantId },
            data: { status: TenantStatus.GRACE_PERIOD },
          }),
        ]);
        movedToGrace += 1;
      }
    }

    const graceExpired = await this.prisma.subscription.findMany({
      where: {
        status: {
          in: [
            SubscriptionStatus.GRACE_PERIOD,
            SubscriptionStatus.PAST_DUE,
            SubscriptionStatus.PAYMENT_FAILED,
          ],
        },
        graceEndsAt: { lt: now },
      },
    });

    for (const sub of graceExpired) {
      await this.prisma.$transaction([
        this.prisma.subscription.update({
          where: { id: sub.id },
          data: { status: SubscriptionStatus.SUSPENDED },
        }),
        this.prisma.tenant.update({
          where: { id: sub.tenantId },
          data: {
            status: TenantStatus.SUSPENDED,
            suspendedAt: now,
            suspensionReason: 'Subscription renewal grace period expired.',
          },
        }),
      ]);
    }

    return {
      processedAt: now.toISOString(),
      expiredTrials: expiredTrials.length,
      movedToGrace,
      finalizedCancellations,
      suspendedAfterGrace: graceExpired.length,
    };
  }

  private addDays(base: Date, days: number): Date {
    return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
  }

  private addBillingPeriod(base: Date, cycle: BillingCycle): Date {
    return this.addDays(base, cycle === BillingCycle.ANNUAL ? 365 : 30);
  }

  private generateInvoiceNumber(): string {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = Math.floor(100000 + Math.random() * 900000);
    return `PVX-INV-${stamp}-${suffix}`;
  }
}
