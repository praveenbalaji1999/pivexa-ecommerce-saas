import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActorType, DomainType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { generateSecureToken } from '../../common/utils/crypto.util';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AddCustomDomainDto } from './dto/tenant-domains.dto';

@Injectable()
export class TenantDomainsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listDomains(tenantId: string) {
    return this.prisma.tenantDomain.findMany({
      where: { tenantId },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async addCustomDomain(tenantId: string, actorId: string, dto: AddCustomDomainDto) {
    const normalized = dto.domain.trim().toLowerCase();
    const existing = await this.prisma.tenantDomain.findUnique({
      where: { domain: normalized },
    });
    if (existing) {
      throw new ConflictException({
        code: 'DOMAIN_ALREADY_IN_USE',
        message: 'This domain is already registered on the platform.',
      });
    }

    const verificationToken = `pivexa-verify-${generateSecureToken(16)}`;
    const created = await this.prisma.tenantDomain.create({
      data: {
        tenantId,
        domain: normalized,
        type: DomainType.CUSTOM,
        isPrimary: false,
        verificationToken,
      },
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_DOMAIN_ADDED',
      resourceType: 'TenantDomain',
      resourceId: created.id,
      afterJson: { domain: created.domain, type: created.type },
    });

    return created;
  }

  async verifyDomain(tenantId: string, domainId: string, actorId: string) {
    // Strictly scoped to tenantId — prevents IDOR across tenants
    const existing = await this.prisma.tenantDomain.findFirst({
      where: { id: domainId, tenantId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'DOMAIN_NOT_FOUND',
        message: 'Domain not found for this tenant.',
      });
    }

    const updated = await this.prisma.tenantDomain.update({
      where: { id: existing.id },
      data: { verifiedAt: new Date(), sslStatus: 'ACTIVE' },
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_DOMAIN_VERIFIED',
      resourceType: 'TenantDomain',
      resourceId: updated.id,
      afterJson: { domain: updated.domain },
    });

    return updated;
  }

  async setPrimaryDomain(tenantId: string, domainId: string, actorId: string) {
    const existing = await this.prisma.tenantDomain.findFirst({
      where: { id: domainId, tenantId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'DOMAIN_NOT_FOUND',
        message: 'Domain not found for this tenant.',
      });
    }
    if (!existing.verifiedAt) {
      throw new BadRequestException({
        code: 'DOMAIN_NOT_VERIFIED',
        message: 'Verify domain ownership before marking it as primary.',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.tenantDomain.updateMany({
        where: { tenantId, isPrimary: true },
        data: { isPrimary: false },
      });
      return tx.tenantDomain.update({
        where: { id: existing.id },
        data: { isPrimary: true },
      });
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_PRIMARY_DOMAIN_CHANGED',
      resourceType: 'TenantDomain',
      resourceId: updated.id,
      afterJson: { domain: updated.domain },
    });

    return updated;
  }

  async removeDomain(tenantId: string, domainId: string, actorId: string) {
    const existing = await this.prisma.tenantDomain.findFirst({
      where: { id: domainId, tenantId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'DOMAIN_NOT_FOUND',
        message: 'Domain not found for this tenant.',
      });
    }
    if (existing.isPrimary || existing.type === DomainType.SUBDOMAIN) {
      throw new BadRequestException({
        code: 'CANNOT_DELETE_PRIMARY_DOMAIN',
        message: 'Primary or default platform subdomain cannot be removed.',
      });
    }

    await this.prisma.tenantDomain.delete({ where: { id: existing.id } });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_DOMAIN_REMOVED',
      resourceType: 'TenantDomain',
      resourceId: existing.id,
      beforeJson: { domain: existing.domain },
    });

    return { deleted: true };
  }

  async resolvePublicStorefront(host: string) {
    const normalized = host.trim().toLowerCase().replace(/:\d+$/, '');
    const domain = await this.prisma.tenantDomain.findUnique({
      where: { domain: normalized },
      include: {
        tenant: {
          select: {
            id: true,
            slug: true,
            businessName: true,
            status: true,
            storeSetting: {
              select: {
                storeName: true,
                tagline: true,
                primaryColor: true,
                secondaryColor: true,
                currency: true,
                seoTitle: true,
                seoDescription: true,
              },
            },
          },
        },
      },
    });

    if (!domain || !domain.verifiedAt) {
      throw new NotFoundException({
        code: 'STOREFRONT_NOT_FOUND',
        message: 'No verified store is configured for this domain.',
      });
    }

    return {
      domain: domain.domain,
      slug: domain.tenant.slug,
      status: domain.tenant.status,
      store: domain.tenant.storeSetting,
    };
  }
}
