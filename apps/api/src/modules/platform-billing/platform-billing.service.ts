import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ActorType,
  BillingCycle,
  InvoiceStatus,
  PaymentProvider,
  PaymentStatus,
  Prisma,
  SubscriptionStatus,
  TenantStatus,
  WebhookScope,
  WebhookStatus,
} from '@prisma/client';
import * as crypto from 'node:crypto';
import { PlatformAnalyticsDto } from '@pivexa/api-contracts';
import { PrismaService } from '../../database/prisma.service';
import { buildPaginatedResult, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PlatformPaymentAdapter } from './providers/platform-payment.adapter';
import {
  CreateSubscriptionCheckoutDto,
  ManualMarkPaidDto,
  VerifySubscriptionPaymentDto,
} from './dto/platform-billing.dto';

@Injectable()
export class PlatformBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly paymentAdapter: PlatformPaymentAdapter,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async createCheckoutOrder(
    tenantId: string,
    actorId: string,
    dto: CreateSubscriptionCheckoutDto,
  ) {
    const invoice = await this.prisma.subscriptionInvoice.findFirst({
      where: { id: dto.invoiceId, tenantId },
      include: { subscription: { include: { plan: true } } },
    });
    if (!invoice) {
      throw new NotFoundException({
        code: 'INVOICE_NOT_FOUND',
        message: 'Subscription invoice not found for your tenant.',
      });
    }
    if (invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException({
        code: 'INVOICE_ALREADY_PAID',
        message: 'This subscription invoice has already been paid.',
      });
    }
    if (dto.provider === PaymentProvider.COD) {
      throw new BadRequestException({
        code: 'INVALID_BILLING_PROVIDER',
        message: 'Cash on delivery is not valid for PIVEXA SaaS subscriptions.',
      });
    }

    const idempotencyKey =
      dto.idempotencyKey || `plat_${invoice.id}_${dto.provider}_${crypto.randomUUID()}`;

    const existingIdempotent = await this.prisma.platformPayment.findUnique({
      where: { idempotencyKey },
    });
    if (existingIdempotent) {
      return { payment: existingIdempotent, invoice };
    }

    // Server-side authoritative amount from SubscriptionInvoice (NEVER trust client amounts!)
    const gatewayOrder = await this.paymentAdapter.createOrder(dto.provider, {
      amount: Number(invoice.totalAmount),
      currency: invoice.currency,
      receipt: invoice.invoiceNumber,
      notes: {
        tenantId,
        subscriptionId: invoice.subscriptionId,
        invoiceId: invoice.id,
      },
    });

    const payment = await this.prisma.platformPayment.create({
      data: {
        tenantId,
        subscriptionId: invoice.subscriptionId,
        invoiceId: invoice.id,
        provider: dto.provider,
        providerOrderId: gatewayOrder.providerOrderId,
        amount: invoice.totalAmount,
        currency: invoice.currency,
        status: PaymentStatus.PENDING,
        idempotencyKey,
        metadataJson: { invoiceNumber: invoice.invoiceNumber },
      },
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'PLATFORM_PAYMENT_INITIATED',
      resourceType: 'PlatformPayment',
      resourceId: payment.id,
      afterJson: {
        provider: dto.provider,
        amount: invoice.totalAmount.toString(),
        invoiceNumber: invoice.invoiceNumber,
      },
    });

    return {
      payment,
      invoice,
      gateway: {
        provider: dto.provider,
        providerOrderId: gatewayOrder.providerOrderId,
        publicKey: gatewayOrder.providerPublicKey,
      },
    };
  }

  /**
   * Server-side payment verification — never marks paid without valid gateway HMAC verification.
   */
  async verifyPayment(
    tenantId: string,
    actorId: string,
    dto: VerifySubscriptionPaymentDto,
  ) {
    const payment = await this.prisma.platformPayment.findFirst({
      where: { id: dto.platformPaymentId, tenantId },
      include: { subscription: true, invoice: true },
    });

    if (!payment) {
      throw new NotFoundException({
        code: 'PAYMENT_NOT_FOUND',
        message: 'Platform payment record not found for this tenant.',
      });
    }

    if (payment.status === PaymentStatus.PAID) {
      return { alreadyPaid: true, payment };
    }

    if (payment.providerOrderId !== dto.providerOrderId) {
      throw new BadRequestException({
        code: 'ORDER_MISMATCH',
        message: 'Provider order ID does not match the payment record.',
      });
    }

    const valid = this.paymentAdapter.verifyClientSignature(payment.provider, {
      providerOrderId: dto.providerOrderId,
      providerPaymentId: dto.providerPaymentId,
      signature: dto.signature,
    });

    if (!valid) {
      await this.auditLogs.record({
        tenantId,
        actorType: ActorType.PLATFORM_USER,
        actorId,
        action: 'PLATFORM_PAYMENT_SIGNATURE_FAILED',
        resourceType: 'PlatformPayment',
        resourceId: payment.id,
      });
      throw new UnauthorizedException({
        code: 'PAYMENT_SIGNATURE_INVALID',
        message: 'Payment signature verification failed.',
      });
    }

    const activated = await this.settlePaymentSuccess(
      payment.id,
      dto.providerPaymentId,
      ActorType.PLATFORM_USER,
      actorId,
    );

    return { alreadyPaid: false, ...activated };
  }

  /**
   * Idempotent, HMAC-verified webhook handler for PIVEXA SaaS subscription payments.
   */
  async handlePlatformWebhook(
    providerRaw: string,
    rawBody: Buffer,
    payload: Record<string, unknown>,
    headers: Record<string, string | string[] | undefined>,
  ) {
    const provider = providerRaw.trim().toUpperCase() as PaymentProvider;
    if (
      provider !== PaymentProvider.RAZORPAY &&
      provider !== PaymentProvider.CASHFREE &&
      provider !== PaymentProvider.PHONEPE
    ) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_WEBHOOK_PROVIDER',
        message: `Unsupported webhook provider: ${providerRaw}`,
      });
    }

    const signatureVerified = this.paymentAdapter.verifyWebhookSignature(
      provider,
      rawBody,
      headers,
    );

    if (!signatureVerified) {
      await this.auditLogs.record({
        actorType: ActorType.WEBHOOK,
        action: 'PLATFORM_WEBHOOK_SIGNATURE_REJECTED',
        resourceType: 'WebhookEvent',
        afterJson: { provider },
      });
      throw new UnauthorizedException({
        code: 'WEBHOOK_SIGNATURE_INVALID',
        message: 'Webhook HMAC signature verification failed.',
      });
    }

    const normalized = this.paymentAdapter.parseWebhookEvent(provider, payload);

    // Idempotency check via unique (provider, externalEventId)
    const existingEvent = await this.prisma.webhookEvent.findUnique({
      where: {
        provider_externalEventId: {
          provider,
          externalEventId: normalized.externalEventId,
        },
      },
    });
    if (existingEvent) {
      return {
        received: true,
        duplicate: true,
        eventId: existingEvent.id,
      };
    }

    const payment = normalized.providerOrderId
      ? await this.prisma.platformPayment.findFirst({
          where: { provider, providerOrderId: normalized.providerOrderId },
        })
      : null;

    const webhookEvent = await this.prisma.webhookEvent.create({
      data: {
        tenantId: payment?.tenantId ?? null,
        scope: WebhookScope.PLATFORM_BILLING,
        provider,
        externalEventId: normalized.externalEventId,
        eventType: normalized.eventType,
        payloadJson: payload as Prisma.InputJsonValue,
        signatureVerified: true,
        status: WebhookStatus.RECEIVED,
      },
    });

    if (!payment || normalized.eventType === 'IGNORED') {
      await this.prisma.webhookEvent.update({
        where: { id: webhookEvent.id },
        data: { status: WebhookStatus.PROCESSED, processedAt: new Date() },
      });
      return { received: true, duplicate: false, status: 'IGNORED', eventId: webhookEvent.id };
    }

    if (normalized.eventType === 'PAYMENT_CAPTURED') {
      if (payment.status !== PaymentStatus.PAID) {
        await this.settlePaymentSuccess(
          payment.id,
          normalized.providerPaymentId || `wh_${webhookEvent.id}`,
          ActorType.WEBHOOK,
          null,
        );
      }
    } else if (normalized.eventType === 'PAYMENT_FAILED') {
      await this.settlePaymentFailure(
        payment.id,
        normalized.failureReason || 'Payment failed at provider',
      );
    }

    await this.prisma.webhookEvent.update({
      where: { id: webhookEvent.id },
      data: { status: WebhookStatus.PROCESSED, processedAt: new Date() },
    });

    return {
      received: true,
      duplicate: false,
      eventType: normalized.eventType,
      eventId: webhookEvent.id,
    };
  }

  async markInvoicePaidManually(actorId: string, invoiceId: string, dto: ManualMarkPaidDto) {
    const invoice = await this.prisma.subscriptionInvoice.findUnique({
      where: { id: invoiceId },
      include: { subscription: true },
    });
    if (!invoice) {
      throw new NotFoundException({ code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' });
    }
    if (invoice.status === InvoiceStatus.PAID) {
      return { alreadyPaid: true, invoice };
    }

    const manualPayment = await this.prisma.platformPayment.create({
      data: {
        tenantId: invoice.tenantId,
        subscriptionId: invoice.subscriptionId,
        invoiceId: invoice.id,
        provider: PaymentProvider.MANUAL,
        providerOrderId: `manual_${invoice.invoiceNumber}`,
        providerPaymentId: `manual_settle_${Date.now()}`,
        amount: invoice.totalAmount,
        currency: invoice.currency,
        status: PaymentStatus.PENDING,
        idempotencyKey: `manual_${invoice.id}_${Date.now()}`,
        metadataJson: { note: dto.referenceNote ?? 'Settled by Master Admin' },
      },
    });

    const result = await this.settlePaymentSuccess(
      manualPayment.id,
      manualPayment.providerPaymentId || 'manual',
      ActorType.PLATFORM_USER,
      actorId,
    );

    return { alreadyPaid: false, ...result };
  }

  async listInvoices(query: PaginationQueryDto, tenantId?: string) {
    const where: Prisma.SubscriptionInvoiceWhereInput = {
      ...(tenantId ? { tenantId } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.subscriptionInvoice.findMany({
        where,
        include: {
          tenant: { select: { id: true, businessName: true, slug: true } },
          subscription: { include: { plan: { select: { code: true, name: true } } } },
        },
        orderBy: { createdAt: query.sortOrder },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.subscriptionInvoice.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async listPayments(query: PaginationQueryDto, tenantId?: string) {
    const where: Prisma.PlatformPaymentWhereInput = {
      ...(tenantId ? { tenantId } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.platformPayment.findMany({
        where,
        include: {
          tenant: { select: { id: true, businessName: true, slug: true } },
          invoice: { select: { id: true, invoiceNumber: true } },
        },
        orderBy: { createdAt: query.sortOrder },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.platformPayment.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  /**
   * Real database-backed Platform Analytics for PIVEXA Master Admin Dashboard.
   */
  async getPlatformAnalytics(): Promise<PlatformAnalyticsDto> {
    const now = new Date();
    const daysAgo30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const daysAgo365 = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    const daysAhead7 = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [
      tenantCounts,
      activePaidSubs,
      trialSubsCount,
      newSubs30d,
      cancelledSubs30d,
      renewalsNext7d,
      revenue30dAgg,
      revenue365dAgg,
      paidPaymentsCount,
      failedPaymentsCount,
      plans,
      recentTenants,
    ] = await Promise.all([
      this.prisma.tenant.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.subscription.findMany({
        where: { status: SubscriptionStatus.ACTIVE },
        include: {
          plan: { select: { id: true, code: true, name: true, monthlyPrice: true, annualPrice: true, currency: true } },
        },
      }),
      this.prisma.subscription.count({ where: { status: SubscriptionStatus.TRIAL } }),
      this.prisma.subscription.count({ where: { createdAt: { gte: daysAgo30 } } }),
      this.prisma.subscription.count({
        where: { status: SubscriptionStatus.CANCELLED, cancelledAt: { gte: daysAgo30 } },
      }),
      this.prisma.subscription.count({
        where: {
          status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.RENEWAL_DUE] },
          currentPeriodEnd: { gte: now, lte: daysAhead7 },
        },
      }),
      this.prisma.platformPayment.aggregate({
        where: { status: PaymentStatus.PAID, createdAt: { gte: daysAgo30 } },
        _sum: { amount: true },
      }),
      this.prisma.platformPayment.aggregate({
        where: { status: PaymentStatus.PAID, createdAt: { gte: daysAgo365 } },
        _sum: { amount: true },
      }),
      this.prisma.platformPayment.count({ where: { status: PaymentStatus.PAID } }),
      this.prisma.platformPayment.count({ where: { status: PaymentStatus.FAILED } }),
      this.prisma.plan.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          code: true,
          name: true,
          _count: {
            select: {
              subscriptions: {
                where: { status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL] } },
              },
            },
          },
        },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.tenant.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: {
          id: true,
          businessName: true,
          slug: true,
          email: true,
          status: true,
          createdAt: true,
        },
      }),
    ]);

    const statusCount = (status: TenantStatus): number =>
      tenantCounts.find((g) => g.status === status)?._count._all ?? 0;

    const totalTenants = tenantCounts.reduce((acc, g) => acc + g._count._all, 0);

    let mrr = 0;
    let currency = 'INR';
    for (const sub of activePaidSubs) {
      currency = sub.plan.currency || currency;
      if (sub.billingCycle === BillingCycle.ANNUAL) {
        mrr += Number(sub.plan.annualPrice) / 12;
      } else {
        mrr += Number(sub.plan.monthlyPrice);
      }
    }
    mrr = Number(mrr.toFixed(2));
    const arr = Number((mrr * 12).toFixed(2));

    const totalAttemptedPayments = paidPaymentsCount + failedPaymentsCount;
    const paymentFailureRatePercent =
      totalAttemptedPayments > 0
        ? Number(((failedPaymentsCount / totalAttemptedPayments) * 100).toFixed(2))
        : 0;
    const renewalSuccessRatePercent =
      totalAttemptedPayments > 0
        ? Number(((paidPaymentsCount / totalAttemptedPayments) * 100).toFixed(2))
        : 100;

    return {
      tenants: {
        total: totalTenants,
        active: statusCount(TenantStatus.ACTIVE),
        trial: statusCount(TenantStatus.TRIAL),
        gracePeriod: statusCount(TenantStatus.GRACE_PERIOD),
        suspended: statusCount(TenantStatus.SUSPENDED),
        expired: statusCount(TenantStatus.EXPIRED),
        blocked: statusCount(TenantStatus.BLOCKED),
        pending: statusCount(TenantStatus.PENDING),
      },
      subscriptions: {
        totalSubscribers: activePaidSubs.length + trialSubsCount,
        active: activePaidSubs.length,
        trial: trialSubsCount,
        newLast30Days: newSubs30d,
        cancelledLast30Days: cancelledSubs30d,
        renewalsDueNext7Days: renewalsNext7d,
      },
      revenue: {
        currency,
        mrr,
        arr,
        collectedLast30Days: Number(revenue30dAgg._sum.amount ?? 0),
        collectedLast365Days: Number(revenue365dAgg._sum.amount ?? 0),
        failedPaymentsCount,
        paymentFailureRatePercent,
        renewalSuccessRatePercent,
      },
      planDistribution: plans.map((p) => ({
        planId: p.id,
        planCode: p.code,
        planName: p.name,
        subscriberCount: p._count.subscriptions,
      })),
      recentRegistrations: recentTenants.map((t) => ({
        id: t.id,
        businessName: t.businessName,
        slug: t.slug,
        email: t.email,
        status: t.status,
        createdAt: t.createdAt.toISOString(),
      })),
    };
  }

  private async settlePaymentSuccess(
    platformPaymentId: string,
    providerPaymentId: string,
    actorType: ActorType,
    actorId: string | null,
  ) {
    const payment = await this.prisma.platformPayment.findUnique({
      where: { id: platformPaymentId },
      include: { subscription: true },
    });
    if (!payment) {
      throw new NotFoundException({ code: 'PAYMENT_NOT_FOUND', message: 'Payment not found.' });
    }

    const now = new Date();
    const days = payment.subscription.billingCycle === BillingCycle.ANNUAL ? 365 : 30;
    const nextPeriodEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextPayment = await tx.platformPayment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.PAID,
          providerPaymentId,
          failureReason: null,
        },
      });

      if (payment.invoiceId) {
        await tx.subscriptionInvoice.update({
          where: { id: payment.invoiceId },
          data: { status: InvoiceStatus.PAID, paidAt: now },
        });
      }

      const nextSub = await tx.subscription.update({
        where: { id: payment.subscriptionId },
        data: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: now,
          currentPeriodEnd: nextPeriodEnd,
          renewalDate: nextPeriodEnd,
          graceEndsAt: null,
          cancelAtPeriodEnd: false,
        },
      });

      await tx.tenant.update({
        where: { id: payment.tenantId },
        data: {
          status: TenantStatus.ACTIVE,
          approvedAt: now,
          suspendedAt: null,
          suspensionReason: null,
        },
      });

      return { payment: nextPayment, subscription: nextSub };
    });

    await this.auditLogs.record({
      tenantId: payment.tenantId,
      actorType,
      actorId,
      action: 'PLATFORM_PAYMENT_SETTLED',
      resourceType: 'PlatformPayment',
      resourceId: payment.id,
      afterJson: {
        providerPaymentId,
        amount: payment.amount.toString(),
        subscriptionStatus: SubscriptionStatus.ACTIVE,
      },
    });

    return updated;
  }

  private async settlePaymentFailure(platformPaymentId: string, reason: string) {
    const payment = await this.prisma.platformPayment.findUnique({
      where: { id: platformPaymentId },
    });
    if (!payment || payment.status === PaymentStatus.PAID) {
      return;
    }

    const graceEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await this.prisma.$transaction([
      this.prisma.platformPayment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.FAILED, failureReason: reason },
      }),
      this.prisma.subscription.update({
        where: { id: payment.subscriptionId },
        data: { status: SubscriptionStatus.PAYMENT_FAILED, graceEndsAt },
      }),
    ]);

    await this.auditLogs.record({
      tenantId: payment.tenantId,
      actorType: ActorType.WEBHOOK,
      action: 'PLATFORM_PAYMENT_FAILED',
      resourceType: 'PlatformPayment',
      resourceId: payment.id,
      afterJson: { reason },
    });
  }
}
