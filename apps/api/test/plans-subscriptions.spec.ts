import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { BillingCycle, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../src/database/prisma.service';
import { AuditLogsService } from '../src/modules/audit-logs/audit-logs.service';
import { PlansService } from '../src/modules/plans/plans.service';
import { EntitlementService } from '../src/modules/subscriptions/entitlement.service';
import { SubscriptionsService } from '../src/modules/subscriptions/subscriptions.service';

describe('Plans, Subscriptions Lifecycle & Backend Entitlement Enforcement', () => {
  const auditStub = { record: jest.fn() } as unknown as AuditLogsService;

  it('prevents deleting a subscription plan that has active/trial subscribers', async () => {
    const prismaMock = {
      plan: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'plan-1',
          code: 'starter',
          name: 'Starter',
        }),
      },
      subscription: {
        count: jest.fn<() => Promise<number>>().mockResolvedValue(4),
      },
    } as unknown as PrismaService;

    const plansService = new PlansService(prismaMock, auditStub);
    await expect(plansService.deleteEligiblePlan('admin-1', 'plan-1')).rejects.toThrow(
      ConflictException,
    );
  });

  it('enforces plan feature flags and numeric quotas strictly in the backend', async () => {
    const prismaMock = {
      subscription: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'sub-1',
          status: SubscriptionStatus.TRIAL,
          plan: {
            id: 'plan-trial',
            name: 'Free Trial',
            maxProducts: 25,
            maxStaff: 2,
            maxOrdersPerMonth: 50,
            maxStorageMb: 256,
            features: [
              { featureKey: 'QR_CODES', enabled: true },
              { featureKey: 'CUSTOM_DOMAIN', enabled: false },
            ],
          },
        }),
      },
      product: {
        count: jest.fn<() => Promise<number>>().mockResolvedValue(25),
      },
      tenantMembership: {
        count: jest.fn<() => Promise<number>>().mockResolvedValue(1),
      },
    } as unknown as PrismaService;

    const entitlement = new EntitlementService(prismaMock);

    // Enabled feature passes
    await expect(entitlement.assertFeatureEnabled('tenant-a', 'QR_CODES')).resolves.toBeUndefined();

    // Disabled feature blocked with 403
    await expect(
      entitlement.assertFeatureEnabled('tenant-a', 'CUSTOM_DOMAIN'),
    ).rejects.toThrow(ForbiddenException);

    // Exceeded product quota (25 + 1 > 25) blocked with 403
    await expect(entitlement.assertQuotaAvailable('tenant-a', 'products', 1)).rejects.toThrow(
      ForbiddenException,
    );

    // Available staff quota (1 + 1 <= 2) allowed
    await expect(
      entitlement.assertQuotaAvailable('tenant-a', 'staff', 1),
    ).resolves.toBeUndefined();
  });

  it('blocks downgrade when current plan has allowDowngrade=false', async () => {
    const prismaMock = {
      subscription: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'sub-pro',
          plan: { id: 'plan-pro', monthlyPrice: 2499, allowUpgrade: true, allowDowngrade: false },
        }),
      },
      plan: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'plan-starter',
          monthlyPrice: 999,
          annualPrice: 9990,
          currency: 'INR',
        }),
      },
    } as unknown as PrismaService;

    const service = new SubscriptionsService(
      prismaMock,
      auditStub,
      new EntitlementService(prismaMock),
    );

    await expect(
      service.changePlan('tenant-a', 'owner-a', {
        planId: 'plan-starter',
        billingCycle: BillingCycle.MONTHLY,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('lifecycle sweep expires ended trials, moves ended active subs to grace, and suspends expired grace periods', async () => {
    const txSpy = jest.fn<() => Promise<unknown>>().mockResolvedValue([]);
    const prismaMock = {
      subscription: {
        findMany: jest
          .fn<() => Promise<unknown>>()
          .mockResolvedValueOnce([{ id: 'sub-trial', tenantId: 't-1' }])
          .mockResolvedValueOnce([
            { id: 'sub-active-renew', tenantId: 't-2', cancelAtPeriodEnd: false, autoRenew: true },
            { id: 'sub-active-cancel', tenantId: 't-3', cancelAtPeriodEnd: true, autoRenew: false },
          ])
          .mockResolvedValueOnce([{ id: 'sub-grace-expired', tenantId: 't-4' }]),
        update: jest.fn(),
      },
      tenant: {
        update: jest.fn(),
      },
      $transaction: txSpy,
    } as unknown as PrismaService;

    const service = new SubscriptionsService(
      prismaMock,
      auditStub,
      new EntitlementService(prismaMock),
    );

    const summary = await service.runLifecycleSweep(new Date());
    expect(summary.expiredTrials).toBe(1);
    expect(summary.movedToGrace).toBe(1);
    expect(summary.finalizedCancellations).toBe(1);
    expect(summary.suspendedAfterGrace).toBe(1);
    expect(txSpy).toHaveBeenCalledTimes(4);
  });
});
