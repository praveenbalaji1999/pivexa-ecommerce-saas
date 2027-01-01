import { describe, expect, it, jest } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BillingCycle, PaymentProvider, PaymentStatus, SubscriptionStatus } from '@prisma/client';
import * as crypto from 'node:crypto';
import { PrismaService } from '../src/database/prisma.service';
import { AuditLogsService } from '../src/modules/audit-logs/audit-logs.service';
import { PlatformBillingService } from '../src/modules/platform-billing/platform-billing.service';
import { PlatformPaymentAdapter } from '../src/modules/platform-billing/providers/platform-payment.adapter';

describe('Platform Billing — HMAC Verification & Idempotent Webhooks', () => {
  const RAZORPAY_SECRET = 'rzp_test_secret_12345';
  const RAZORPAY_WEBHOOK_SECRET = 'rzp_webhook_secret_67890';
  const CASHFREE_WEBHOOK_SECRET = 'cf_webhook_secret_abcde';

  const config = new ConfigService({
    PLATFORM_RAZORPAY_KEY_SECRET: RAZORPAY_SECRET,
    PLATFORM_RAZORPAY_WEBHOOK_SECRET: RAZORPAY_WEBHOOK_SECRET,
    PLATFORM_CASHFREE_WEBHOOK_SECRET: CASHFREE_WEBHOOK_SECRET,
  });

  const adapter = new PlatformPaymentAdapter(config);

  it('verifies valid Razorpay client & webhook HMAC-SHA256 signatures and rejects tampered ones', () => {
    const orderId = 'order_PVX123';
    const paymentId = 'pay_PVX456';
    const validSig = crypto
      .createHmac('sha256', RAZORPAY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(
      adapter.verifyClientSignature(PaymentProvider.RAZORPAY, {
        providerOrderId: orderId,
        providerPaymentId: paymentId,
        signature: validSig,
      }),
    ).toBe(true);

    expect(
      adapter.verifyClientSignature(PaymentProvider.RAZORPAY, {
        providerOrderId: orderId,
        providerPaymentId: paymentId,
        signature: '0'.repeat(64),
      }),
    ).toBe(false);

    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', id: 'evt_1' }));
    const webhookSig = crypto
      .createHmac('sha256', RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    expect(
      adapter.verifyWebhookSignature(PaymentProvider.RAZORPAY, rawBody, {
        'x-razorpay-signature': webhookSig,
      }),
    ).toBe(true);

    expect(
      adapter.verifyWebhookSignature(PaymentProvider.RAZORPAY, rawBody, {
        'x-razorpay-signature': 'tampered',
      }),
    ).toBe(false);
  });

  it('verifies Cashfree timestamp+body webhook HMAC signature', () => {
    const ts = '1735500000';
    const rawBody = Buffer.from(JSON.stringify({ type: 'PAYMENT_SUCCESS_WEBHOOK', id: 'cf_evt_1' }));
    const sig = crypto
      .createHmac('sha256', CASHFREE_WEBHOOK_SECRET)
      .update(ts + rawBody.toString('utf8'))
      .digest('base64');

    expect(
      adapter.verifyWebhookSignature(PaymentProvider.CASHFREE, rawBody, {
        'x-webhook-timestamp': ts,
        'x-webhook-signature': sig,
      }),
    ).toBe(true);
  });

  it('rejects webhook with invalid HMAC signature and records security audit log', async () => {
    const auditRecord = jest.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined);
    const service = new PlatformBillingService(
      {} as PrismaService,
      adapter,
      { record: auditRecord } as unknown as AuditLogsService,
    );

    const body = { id: 'evt_spoofed', event: 'payment.captured' };
    await expect(
      service.handlePlatformWebhook(
        'razorpay',
        Buffer.from(JSON.stringify(body)),
        body,
        { 'x-razorpay-signature': 'spoofed-signature' },
      ),
    ).rejects.toThrow(UnauthorizedException);

    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PLATFORM_WEBHOOK_SIGNATURE_REJECTED' }),
    );
  });

  it('processes valid Razorpay payment.captured webhook once and treats duplicate delivery idempotently', async () => {
    const seenEvents = new Map<string, { id: string }>();
    const settledSubUpdates = jest.fn();

    const prismaMock = {
      webhookEvent: {
        findUnique: jest.fn(async (args: { where: { provider_externalEventId: { externalEventId: string } } }) => {
          return seenEvents.get(args.where.provider_externalEventId.externalEventId) ?? null;
        }),
        create: jest.fn(async (args: { data: { externalEventId: string } }) => {
          const rec = { id: 'wh-1' };
          seenEvents.set(args.data.externalEventId, rec);
          return rec;
        }),
        update: jest.fn<() => Promise<unknown>>().mockResolvedValue({}),
      },
      platformPayment: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'pp-1',
          tenantId: 'tenant-a',
          subscriptionId: 'sub-1',
          invoiceId: 'inv-1',
          amount: 999,
          status: PaymentStatus.PENDING,
        }),
        findUnique: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'pp-1',
          tenantId: 'tenant-a',
          subscriptionId: 'sub-1',
          invoiceId: 'inv-1',
          amount: 999,
          status: PaymentStatus.PENDING,
          subscription: { billingCycle: BillingCycle.MONTHLY },
        }),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
        const tx = {
          platformPayment: { update: jest.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'pp-1', status: PaymentStatus.PAID }) },
          subscriptionInvoice: { update: jest.fn<() => Promise<unknown>>().mockResolvedValue({}) },
          subscription: {
            update: jest.fn(async () => {
              settledSubUpdates();
              return { id: 'sub-1', status: SubscriptionStatus.ACTIVE };
            }),
          },
          tenant: { update: jest.fn<() => Promise<unknown>>().mockResolvedValue({}) },
        };
        return cb(tx);
      }),
    } as unknown as PrismaService;

    const service = new PlatformBillingService(
      prismaMock,
      adapter,
      { record: jest.fn() } as unknown as AuditLogsService,
    );

    const payload = {
      id: 'evt_rzp_unique_100',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: 'pay_100', order_id: 'order_100' },
        },
      },
    };
    const rawBody = Buffer.from(JSON.stringify(payload));
    const sig = crypto
      .createHmac('sha256', RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    // First delivery -> processed and activates subscription
    const first = await service.handlePlatformWebhook('razorpay', rawBody, payload, {
      'x-razorpay-signature': sig,
    });
    expect(first.duplicate).toBe(false);
    expect(first.eventType).toBe('PAYMENT_CAPTURED');
    expect(settledSubUpdates).toHaveBeenCalledTimes(1);

    // Second (duplicate) delivery -> idempotent no-op, subscription NOT updated twice!
    const second = await service.handlePlatformWebhook('razorpay', rawBody, payload, {
      'x-razorpay-signature': sig,
    });
    expect(second.duplicate).toBe(true);
    expect(settledSubUpdates).toHaveBeenCalledTimes(1);
  });
});
