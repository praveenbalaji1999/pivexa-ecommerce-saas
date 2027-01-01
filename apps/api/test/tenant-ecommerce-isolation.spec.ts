import { describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider, PaymentStatus, Prisma } from '@prisma/client';
import * as crypto from 'node:crypto';
import { decryptSecret, encryptSecret } from '../src/common/utils/encryption.util';
import { PrismaService } from '../src/database/prisma.service';
import { AuditLogsService } from '../src/modules/audit-logs/audit-logs.service';
import { CatalogService } from '../src/modules/catalog/catalog.service';
import { CouponsService } from '../src/modules/coupons/coupons.service';
import { InventoryService } from '../src/modules/inventory/inventory.service';
import { OrdersService } from '../src/modules/orders/orders.service';
import { PaymentProvidersService } from '../src/modules/payment-providers/payment-providers.service';

describe('Phase 5 — Tenant E-Commerce Security, Concurrency & Isolation', () => {
  const TEST_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  it('encrypts and decrypts tenant payment secrets with AES-256-GCM and rejects tampering', () => {
    const plain = 'rzp_live_tenant_secret_XYZ987';
    const cipher = encryptSecret(plain, TEST_KEY);

    expect(cipher).not.toContain(plain);
    expect(decryptSecret(cipher, TEST_KEY)).toBe(plain);

    const tampered = cipher.slice(0, -4) + 'AAAA';
    expect(() => decryptSecret(tampered, TEST_KEY)).toThrow();
  });

  it('never returns encryptedCredentials in PaymentProvidersService.listConnections', async () => {
    const prismaMock = {
      tenantPaymentConnection: {
        findMany: jest.fn<() => Promise<unknown>>().mockResolvedValue([
          {
            id: 'conn-1',
            tenantId: 'tenant-a',
            provider: PaymentProvider.RAZORPAY,
            mode: 'TENANT_DIRECT',
            isEnabled: true,
            isTestMode: true,
            publicKey: 'rzp_test_pub',
            encryptedCredentials: 'v1:iv:tag:secret',
            encryptedWebhookSecret: 'v1:iv:tag:whsec',
            verifiedAt: null,
            updatedAt: new Date(),
          },
        ]),
      },
    } as unknown as PrismaService;

    const service = new PaymentProvidersService(
      prismaMock,
      new ConfigService({ CREDENTIALS_ENCRYPTION_KEY: TEST_KEY }),
      { record: jest.fn() } as unknown as AuditLogsService,
    );

    const list = await service.listConnections('tenant-a');
    expect(list[0].hasSecretConfigured).toBe(true);
    expect((list[0] as Record<string, unknown>).encryptedCredentials).toBeUndefined();
    expect((list[0] as Record<string, unknown>).encryptedWebhookSecret).toBeUndefined();
  });

  it('prevents overselling during checkout stock reservation and detects optimistic lock races', async () => {
    const invService = new InventoryService({} as PrismaService);

    // Case 1: Requested qty (3) exceeds available (5 onHand - 3 reserved = 2)
    const txOutOfStock = {
      inventoryBalance: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'bal-1',
          onHandQty: 5,
          reservedQty: 3,
          version: 1,
        }),
      },
    } as unknown as Prisma.TransactionClient;

    await expect(
      invService.reserveStockInTransaction(txOutOfStock, 'tenant-a', 'ord-1', [
        { productId: 'prod-1', quantity: 3 },
      ]),
    ).rejects.toThrow(ConflictException);

    // Case 2: Concurrent transaction incremented version -> updateMany returns count: 0
    const txRace = {
      inventoryBalance: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'bal-1',
          onHandQty: 10,
          reservedQty: 0,
          version: 2,
        }),
        updateMany: jest.fn<() => Promise<unknown>>().mockResolvedValue({ count: 0 }),
      },
    } as unknown as Prisma.TransactionClient;

    await expect(
      invService.reserveStockInTransaction(txRace, 'tenant-a', 'ord-2', [
        { productId: 'prod-1', quantity: 2 },
      ]),
    ).rejects.toThrow(ConflictException);
  });

  it('enforces cross-tenant isolation for products and coupons', async () => {
    const prismaMock = {
      product: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
      },
      coupon: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const catalog = new CatalogService(prismaMock);
    const coupons = new CouponsService(prismaMock);

    // Tenant A cannot fetch or archive Tenant B product
    await expect(catalog.getProductById('tenant-a', 'prod-of-tenant-b')).rejects.toThrow(
      NotFoundException,
    );
    await expect(catalog.archiveProduct('tenant-a', 'prod-of-tenant-b')).rejects.toThrow(
      NotFoundException,
    );

    // Tenant A cannot delete Tenant B coupon
    await expect(coupons.remove('tenant-a', 'coupon-of-tenant-b')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('verifies tenant-specific HMAC webhook secret and processes tenant payment webhook idempotently', async () => {
    const tenantWebhookSecret = 'tenant_a_wh_secret_999';
    const seenEvents = new Map<string, { id: string }>();
    const commitSpy = jest.fn();

    const prismaMock = {
      tenant: {
        findUnique: jest.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'tenant-a', slug: 'shop-a' }),
      },
      webhookEvent: {
        findUnique: jest.fn(async (args: { where: { provider_externalEventId: { externalEventId: string } } }) =>
          seenEvents.get(args.where.provider_externalEventId.externalEventId) ?? null,
        ),
        create: jest.fn(async (args: { data: { externalEventId: string } }) => {
          const r = { id: 'wh-t1' };
          seenEvents.set(args.data.externalEventId, r);
          return r;
        }),
        update: jest.fn<() => Promise<unknown>>().mockResolvedValue({}),
      },
      storePayment: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'sp-1',
          orderId: 'ord-1',
          status: PaymentStatus.PENDING,
        }),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          storePayment: { update: jest.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'sp-1', orderId: 'ord-1', status: PaymentStatus.PAID }) },
          order: { update: jest.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'ord-1' }) },
          orderStatusHistory: { create: jest.fn<() => Promise<unknown>>().mockResolvedValue({}) },
        }),
      ),
    } as unknown as PrismaService;

    const paymentProvidersStub = {
      getDecryptedGatewayConfig: jest.fn<() => Promise<unknown>>().mockResolvedValue({
        provider: PaymentProvider.RAZORPAY,
        webhookSecret: tenantWebhookSecret,
      }),
    } as unknown as PaymentProvidersService;

    const inventoryStub = {
      commitOrderReservationsInTransaction: jest.fn(async () => {
        commitSpy();
      }),
    } as unknown as InventoryService;

    const ordersService = new OrdersService(
      prismaMock,
      inventoryStub,
      paymentProvidersStub,
      { record: jest.fn() } as unknown as AuditLogsService,
    );

    const payload = {
      id: 'evt_tenant_order_555',
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_t555', order_id: 'gw_ORD-1' } } },
    };
    const rawBody = Buffer.from(JSON.stringify(payload));
    const validSig = crypto
      .createHmac('sha256', tenantWebhookSecret)
      .update(rawBody)
      .digest('hex');

    // Spoofed signature rejected
    await expect(
      ordersService.handleTenantPaymentWebhook('shop-a', 'razorpay', rawBody, payload, {
        'x-razorpay-signature': 'bad-sig',
      }),
    ).rejects.toThrow(UnauthorizedException);

    // Valid first webhook commits stock once
    const first = await ordersService.handleTenantPaymentWebhook('shop-a', 'razorpay', rawBody, payload, {
      'x-razorpay-signature': validSig,
    });
    expect(first.duplicate).toBe(false);
    expect(commitSpy).toHaveBeenCalledTimes(1);

    // Duplicate delivery ignored idempotently
    const second = await ordersService.handleTenantPaymentWebhook('shop-a', 'razorpay', rawBody, payload, {
      'x-razorpay-signature': validSig,
    });
    expect(second.duplicate).toBe(true);
    expect(commitSpy).toHaveBeenCalledTimes(1);
  });

  it('prevents refund amount from exceeding paid order amount', async () => {
    const prismaMock = {
      order: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'ord-1',
          currency: 'INR',
          payments: [{ id: 'sp-1', amount: 500, status: PaymentStatus.PAID }],
          refunds: [{ amount: 300, status: 'PROCESSED' }],
        }),
      },
    } as unknown as PrismaService;

    const ordersService = new OrdersService(
      prismaMock,
      {} as InventoryService,
      {} as PaymentProvidersService,
      { record: jest.fn() } as unknown as AuditLogsService,
    );

    await expect(
      ordersService.createRefund('tenant-a', 'owner-a', {
        orderId: 'ord-1',
        amount: 250, // 300 + 250 > 500!
        reason: 'Customer return partial refund',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
