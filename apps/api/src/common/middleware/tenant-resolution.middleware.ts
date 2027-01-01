import { ForbiddenException, Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Response } from 'express';
import { PrismaService } from '../../database/prisma.service';
import { PivexaRequest } from '../types/request-context.type';

const STOREFRONT_ALLOWED_STATUSES = new Set(['TRIAL', 'ACTIVE', 'GRACE_PERIOD']);

@Injectable()
export class TenantResolutionMiddleware implements NestMiddleware {
  constructor(private readonly prisma: PrismaService) {}

  async use(req: PivexaRequest, _res: Response, next: NextFunction): Promise<void> {
    const storeDomainHeader = req.headers['x-store-domain'];
    if (typeof storeDomainHeader !== 'string' || storeDomainHeader.trim().length === 0) {
      next();
      return;
    }

    const normalizedDomain = storeDomainHeader.trim().toLowerCase().replace(/:\d+$/, '');
    const domainRecord = await this.prisma.tenantDomain.findUnique({
      where: { domain: normalizedDomain },
      include: {
        tenant: {
          select: { id: true, slug: true, status: true },
        },
      },
    });

    if (!domainRecord || !domainRecord.verifiedAt) {
      throw new ForbiddenException({
        code: 'TENANT_DOMAIN_NOT_VERIFIED',
        message: 'Store domain is unknown or not verified.',
      });
    }

    if (!STOREFRONT_ALLOWED_STATUSES.has(domainRecord.tenant.status)) {
      throw new ForbiddenException({
        code: 'TENANT_STORE_UNAVAILABLE',
        message: 'This storefront is currently unavailable.',
      });
    }

    req.tenantContext = {
      tenantId: domainRecord.tenant.id,
      slug: domainRecord.tenant.slug,
      domain: domainRecord.domain,
      status: domainRecord.tenant.status,
    };

    next();
  }
}
