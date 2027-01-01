import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from '@prisma/client';
import * as crypto from 'node:crypto';

export interface CreatePlatformOrderInput {
  amount: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface CreatePlatformOrderResult {
  providerOrderId: string;
  providerPublicKey?: string;
  checkoutPayload?: Record<string, unknown>;
}

export interface VerifyPlatformPaymentInput {
  providerOrderId: string;
  providerPaymentId: string;
  signature: string;
}

export interface NormalizedPlatformWebhook {
  externalEventId: string;
  eventType: 'PAYMENT_CAPTURED' | 'PAYMENT_FAILED' | 'IGNORED';
  providerOrderId?: string;
  providerPaymentId?: string;
  failureReason?: string;
}

/**
 * PIVEXA Platform Billing Payment Provider Adapter (SaaS Subscription Fees ONLY).
 * Completely separate from Tenant Customer Payment Connections.
 */
@Injectable()
export class PlatformPaymentAdapter {
  constructor(private readonly configService: ConfigService) {}

  async createOrder(
    provider: PaymentProvider,
    input: CreatePlatformOrderInput,
  ): Promise<CreatePlatformOrderResult> {
    if (provider === PaymentProvider.MANUAL) {
      return {
        providerOrderId: `manual_${input.receipt}`,
      };
    }

    if (provider === PaymentProvider.RAZORPAY) {
      const keyId = this.configService.get<string>('PLATFORM_RAZORPAY_KEY_ID') || '';
      const keySecret = this.configService.get<string>('PLATFORM_RAZORPAY_KEY_SECRET') || '';
      if (!keyId || !keySecret) {
        throw new ServiceUnavailableException({
          code: 'PROVIDER_NOT_CONFIGURED',
          message:
            'Razorpay platform billing credentials (PLATFORM_RAZORPAY_KEY_ID / PLATFORM_RAZORPAY_KEY_SECRET) are not configured.',
        });
      }

      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(input.amount * 100),
          currency: input.currency,
          receipt: input.receipt,
          notes: input.notes ?? {},
        }),
      });

      if (!response.ok) {
        throw new ServiceUnavailableException({
          code: 'PAYMENT_GATEWAY_ERROR',
          message: `Razorpay order creation failed with HTTP ${response.status}.`,
        });
      }
      const data = (await response.json()) as { id: string };
      return {
        providerOrderId: data.id,
        providerPublicKey: keyId,
      };
    }

    if (provider === PaymentProvider.CASHFREE) {
      const appId = this.configService.get<string>('PLATFORM_CASHFREE_APP_ID') || '';
      const secretKey = this.configService.get<string>('PLATFORM_CASHFREE_SECRET_KEY') || '';
      if (!appId || !secretKey) {
        throw new ServiceUnavailableException({
          code: 'PROVIDER_NOT_CONFIGURED',
          message:
            'Cashfree platform billing credentials (PLATFORM_CASHFREE_APP_ID / PLATFORM_CASHFREE_SECRET_KEY) are not configured.',
        });
      }
      throw new ServiceUnavailableException({
        code: 'PROVIDER_LIVE_CALL_REQUIRED',
        message: 'Cashfree order API endpoint requires verified sandbox/production environment URL.',
      });
    }

    if (provider === PaymentProvider.PHONEPE) {
      const merchantId = this.configService.get<string>('PLATFORM_PHONEPE_MERCHANT_ID') || '';
      const saltKey = this.configService.get<string>('PLATFORM_PHONEPE_SALT_KEY') || '';
      if (!merchantId || !saltKey) {
        throw new ServiceUnavailableException({
          code: 'PROVIDER_NOT_CONFIGURED',
          message:
            'PhonePe platform billing credentials (PLATFORM_PHONEPE_MERCHANT_ID / PLATFORM_PHONEPE_SALT_KEY) are not configured.',
        });
      }
      throw new ServiceUnavailableException({
        code: 'PROVIDER_LIVE_CALL_REQUIRED',
        message: 'PhonePe pay API endpoint requires verified sandbox/production merchant onboarding.',
      });
    }

    throw new ServiceUnavailableException({
      code: 'UNSUPPORTED_PROVIDER',
      message: `Unsupported platform payment provider: ${provider}`,
    });
  }

  verifyClientSignature(provider: PaymentProvider, input: VerifyPlatformPaymentInput): boolean {
    if (provider === PaymentProvider.RAZORPAY) {
      const secret = this.configService.get<string>('PLATFORM_RAZORPAY_KEY_SECRET') || '';
      if (!secret) {
        return false;
      }
      const expected = crypto
        .createHmac('sha256', secret)
        .update(`${input.providerOrderId}|${input.providerPaymentId}`)
        .digest('hex');
      return this.safeCompare(expected, input.signature);
    }

    if (provider === PaymentProvider.CASHFREE) {
      const secret = this.configService.get<string>('PLATFORM_CASHFREE_SECRET_KEY') || '';
      if (!secret) {
        return false;
      }
      const expected = crypto
        .createHmac('sha256', secret)
        .update(`${input.providerOrderId}|${input.providerPaymentId}`)
        .digest('base64');
      return this.safeCompare(expected, input.signature);
    }

    if (provider === PaymentProvider.PHONEPE) {
      const saltKey = this.configService.get<string>('PLATFORM_PHONEPE_SALT_KEY') || '';
      const saltIndex = this.configService.get<string>('PLATFORM_PHONEPE_SALT_INDEX') || '1';
      if (!saltKey) {
        return false;
      }
      const hash = crypto
        .createHash('sha256')
        .update(`${input.providerOrderId}|${input.providerPaymentId}${saltKey}`)
        .digest('hex');
      return this.safeCompare(`${hash}###${saltIndex}`, input.signature);
    }

    return false;
  }

  verifyWebhookSignature(
    provider: PaymentProvider,
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): boolean {
    const getHeader = (name: string): string => {
      const val = headers[name.toLowerCase()];
      return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
    };

    if (provider === PaymentProvider.RAZORPAY) {
      const secret = this.configService.get<string>('PLATFORM_RAZORPAY_WEBHOOK_SECRET') || '';
      const sig = getHeader('x-razorpay-signature');
      if (!secret || !sig) {
        return false;
      }
      const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
      return this.safeCompare(expected, sig);
    }

    if (provider === PaymentProvider.CASHFREE) {
      const secret = this.configService.get<string>('PLATFORM_CASHFREE_WEBHOOK_SECRET') || '';
      const sig = getHeader('x-webhook-signature');
      const timestamp = getHeader('x-webhook-timestamp');
      if (!secret || !sig || !timestamp) {
        return false;
      }
      const expected = crypto
        .createHmac('sha256', secret)
        .update(timestamp + rawBody.toString('utf8'))
        .digest('base64');
      return this.safeCompare(expected, sig);
    }

    if (provider === PaymentProvider.PHONEPE) {
      const saltKey = this.configService.get<string>('PLATFORM_PHONEPE_SALT_KEY') || '';
      const saltIndex = this.configService.get<string>('PLATFORM_PHONEPE_SALT_INDEX') || '1';
      const xVerify = getHeader('x-verify');
      if (!saltKey || !xVerify) {
        return false;
      }
      let base64Response = '';
      try {
        const parsed = JSON.parse(rawBody.toString('utf8')) as { response?: string };
        base64Response = parsed.response ?? '';
      } catch {
        return false;
      }
      if (!base64Response) {
        return false;
      }
      const expected = `${crypto.createHash('sha256').update(base64Response + saltKey).digest('hex')}###${saltIndex}`;
      return this.safeCompare(expected, xVerify);
    }

    return false;
  }

  parseWebhookEvent(
    provider: PaymentProvider,
    payload: Record<string, unknown>,
  ): NormalizedPlatformWebhook {
    if (provider === PaymentProvider.RAZORPAY) {
      const event = String(payload.event || '');
      const paymentEntity = (
        payload.payload as { payment?: { entity?: Record<string, unknown> } } | undefined
      )?.payment?.entity;
      const paymentId = paymentEntity?.id ? String(paymentEntity.id) : undefined;
      const orderId = paymentEntity?.order_id ? String(paymentEntity.order_id) : undefined;
      const externalEventId = String(
        payload.id || `${event}:${paymentId || orderId || Date.now()}`,
      );

      if (event === 'payment.captured' || event === 'order.paid') {
        return {
          externalEventId,
          eventType: 'PAYMENT_CAPTURED',
          providerOrderId: orderId,
          providerPaymentId: paymentId,
        };
      }
      if (event === 'payment.failed') {
        return {
          externalEventId,
          eventType: 'PAYMENT_FAILED',
          providerOrderId: orderId,
          providerPaymentId: paymentId,
          failureReason: String(paymentEntity?.error_description || 'Payment failed'),
        };
      }
      return { externalEventId, eventType: 'IGNORED' };
    }

    // Generic Cashfree / PhonePe normalized fallback structure
    const eventTypeRaw = String(payload.type || payload.event || '').toUpperCase();
    const data = (payload.data as Record<string, unknown> | undefined) ?? payload;
    const orderId = data.order_id ? String(data.order_id) : undefined;
    const paymentId = data.payment_id ? String(data.payment_id) : undefined;
    const externalEventId = String(payload.event_id || payload.id || `${eventTypeRaw}:${orderId}`);

    if (eventTypeRaw.includes('SUCCESS') || eventTypeRaw.includes('CAPTURED')) {
      return {
        externalEventId,
        eventType: 'PAYMENT_CAPTURED',
        providerOrderId: orderId,
        providerPaymentId: paymentId,
      };
    }
    if (eventTypeRaw.includes('FAIL')) {
      return {
        externalEventId,
        eventType: 'PAYMENT_FAILED',
        providerOrderId: orderId,
        providerPaymentId: paymentId,
        failureReason: String(data.reason || 'Payment failed'),
      };
    }
    return { externalEventId, eventType: 'IGNORED' };
  }

  private safeCompare(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) {
      return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
  }
}
