import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActorType, PaymentConnectionMode, PaymentProvider } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { decryptSecret, encryptSecret } from '../../common/utils/encryption.util';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { UpsertTenantPaymentProviderDto } from './dto/payment-providers.dto';

export interface DecryptedTenantGatewayConfig {
  provider: PaymentProvider;
  mode: PaymentConnectionMode;
  isEnabled: boolean;
  isTestMode: boolean;
  publicKey: string | null;
  secretKey: string | null;
  webhookSecret: string | null;
}

/**
 * Tenant Customer Payment Connections (strictly isolated from PIVEXA SaaS subscription billing).
 * Stores tenant-owned gateway credentials encrypted with AES-256-GCM.
 */
@Injectable()
export class PaymentProvidersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listConnections(tenantId: string) {
    const rows = await this.prisma.tenantPaymentConnection.findMany({
      where: { tenantId },
      orderBy: { provider: 'asc' },
    });

    // NEVER return encryptedCredentials or encryptedWebhookSecret to clients
    return rows.map((row) => ({
      id: row.id,
      provider: row.provider,
      mode: row.mode,
      isEnabled: row.isEnabled,
      isTestMode: row.isTestMode,
      publicKey: row.publicKey,
      hasSecretConfigured: Boolean(row.encryptedCredentials),
      hasWebhookSecretConfigured: Boolean(row.encryptedWebhookSecret),
      verifiedAt: row.verifiedAt,
      updatedAt: row.updatedAt,
    }));
  }

  async listPublicMethods(tenantId: string) {
    const rows = await this.prisma.tenantPaymentConnection.findMany({
      where: { tenantId, isEnabled: true },
      select: {
        provider: true,
        mode: true,
        isTestMode: true,
        publicKey: true,
      },
      orderBy: { provider: 'asc' },
    });

    return rows;
  }

  async upsertConnection(
    tenantId: string,
    actorId: string,
    providerRaw: string,
    dto: UpsertTenantPaymentProviderDto,
  ) {
    const provider = providerRaw.trim().toUpperCase() as PaymentProvider;
    const allowed: PaymentProvider[] = [
      PaymentProvider.RAZORPAY,
      PaymentProvider.CASHFREE,
      PaymentProvider.PHONEPE,
      PaymentProvider.COD,
    ];
    if (!allowed.includes(provider)) {
      throw new BadRequestException({
        code: 'INVALID_PAYMENT_PROVIDER',
        message: `Unsupported tenant payment provider: ${providerRaw}`,
      });
    }

    const encKey = this.configService.get<string>('CREDENTIALS_ENCRYPTION_KEY');
    const existing = await this.prisma.tenantPaymentConnection.findUnique({
      where: { tenantId_provider: { tenantId, provider } },
    });

    if (
      dto.isEnabled &&
      provider !== PaymentProvider.COD &&
      !dto.secretKey &&
      !existing?.encryptedCredentials
    ) {
      throw new BadRequestException({
        code: 'GATEWAY_SECRET_REQUIRED',
        message: `Provide a valid secretKey to enable ${provider}.`,
      });
    }

    const encryptedCredentials = dto.secretKey
      ? encryptSecret(dto.secretKey.trim(), encKey)
      : existing?.encryptedCredentials ?? null;
    const encryptedWebhookSecret = dto.webhookSecret
      ? encryptSecret(dto.webhookSecret.trim(), encKey)
      : existing?.encryptedWebhookSecret ?? null;

    const saved = await this.prisma.tenantPaymentConnection.upsert({
      where: { tenantId_provider: { tenantId, provider } },
      create: {
        tenantId,
        provider,
        mode: dto.mode ?? PaymentConnectionMode.TENANT_DIRECT,
        isEnabled: dto.isEnabled,
        isTestMode: dto.isTestMode ?? true,
        publicKey: dto.publicKey?.trim() ?? null,
        encryptedCredentials,
        encryptedWebhookSecret,
        verifiedAt: provider === PaymentProvider.COD ? new Date() : null,
      },
      update: {
        ...(dto.mode !== undefined ? { mode: dto.mode } : {}),
        isEnabled: dto.isEnabled,
        ...(dto.isTestMode !== undefined ? { isTestMode: dto.isTestMode } : {}),
        ...(dto.publicKey !== undefined ? { publicKey: dto.publicKey.trim() } : {}),
        encryptedCredentials,
        encryptedWebhookSecret,
      },
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_PAYMENT_PROVIDER_UPDATED',
      resourceType: 'TenantPaymentConnection',
      resourceId: saved.id,
      afterJson: {
        provider,
        mode: saved.mode,
        isEnabled: saved.isEnabled,
        isTestMode: saved.isTestMode,
      },
    });

    return {
      id: saved.id,
      provider: saved.provider,
      mode: saved.mode,
      isEnabled: saved.isEnabled,
      isTestMode: saved.isTestMode,
      publicKey: saved.publicKey,
      hasSecretConfigured: Boolean(saved.encryptedCredentials),
      hasWebhookSecretConfigured: Boolean(saved.encryptedWebhookSecret),
      updatedAt: saved.updatedAt,
    };
  }

  async deleteConnection(tenantId: string, actorId: string, providerRaw: string) {
    const provider = providerRaw.trim().toUpperCase() as PaymentProvider;
    const existing = await this.prisma.tenantPaymentConnection.findUnique({
      where: { tenantId_provider: { tenantId, provider } },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'PAYMENT_CONNECTION_NOT_FOUND',
        message: 'Payment provider connection not found for this tenant.',
      });
    }

    await this.prisma.tenantPaymentConnection.delete({ where: { id: existing.id } });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_PAYMENT_PROVIDER_REMOVED',
      resourceType: 'TenantPaymentConnection',
      resourceId: existing.id,
      beforeJson: { provider },
    });

    return { deleted: true };
  }

  /**
   * Backend-only helper to decrypt credentials in memory for server-side checkout/verification.
   */
  async getDecryptedGatewayConfig(
    tenantId: string,
    provider: PaymentProvider,
  ): Promise<DecryptedTenantGatewayConfig> {
    const conn = await this.prisma.tenantPaymentConnection.findUnique({
      where: { tenantId_provider: { tenantId, provider } },
    });
    if (!conn || !conn.isEnabled) {
      throw new BadRequestException({
        code: 'TENANT_PAYMENT_PROVIDER_NOT_ENABLED',
        message: `Payment provider "${provider}" is not enabled for this store.`,
      });
    }

    const encKey = this.configService.get<string>('CREDENTIALS_ENCRYPTION_KEY');
    return {
      provider: conn.provider,
      mode: conn.mode,
      isEnabled: conn.isEnabled,
      isTestMode: conn.isTestMode,
      publicKey: conn.publicKey,
      secretKey: conn.encryptedCredentials ? decryptSecret(conn.encryptedCredentials, encKey) : null,
      webhookSecret: conn.encryptedWebhookSecret
        ? decryptSecret(conn.encryptedWebhookSecret, encKey)
        : null,
    };
  }
}
