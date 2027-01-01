import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../database/prisma.service';
import { TENANT_SCOPED_KEY, TenantScopedOptions } from '../decorators/auth.decorators';
import { PivexaRequest } from '../types/request-context.type';

const BLOCKED_TENANT_STATUSES = new Set(['BLOCKED']);
const RESTRICTED_TENANT_STATUSES = new Set(['SUSPENDED', 'EXPIRED']);

@Injectable()
export class TenantMembershipGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<TenantScopedOptions | undefined>(
      TENANT_SCOPED_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest<PivexaRequest>();
    const actor = request.actor;
    if (!actor) {
      throw new ForbiddenException({
        code: 'TENANT_AUTH_REQUIRED',
        message: 'Authenticated tenant membership is required.',
      });
    }

    // Customer actors must match the verified domain tenant context
    if (actor.actorType === 'CUSTOMER') {
      if (!request.tenantContext || request.tenantContext.tenantId !== actor.tenantId) {
        throw new ForbiddenException({
          code: 'CROSS_TENANT_ACCESS_DENIED',
          message: 'Customer session does not match the resolved storefront tenant.',
        });
      }
      return true;
    }

    // Resolve target tenant strictly via verified JWT tid OR X-Tenant-Slug verified against DB membership
    const slugHeader = request.headers['x-tenant-slug'];
    const requestedSlug =
      typeof slugHeader === 'string' && slugHeader.trim().length > 0
        ? slugHeader.trim().toLowerCase()
        : undefined;

    // Audited support impersonation path (already verified active in JwtAuthGuard)
    if (actor.impersonatedById && actor.tenantId) {
      const targetTenant = await this.prisma.tenant.findUnique({
        where: { id: actor.tenantId },
        select: { id: true, slug: true, status: true },
      });
      if (!targetTenant) {
        throw new ForbiddenException({ code: 'TENANT_NOT_FOUND', message: 'Target tenant not found.' });
      }
      if (requestedSlug && requestedSlug !== targetTenant.slug) {
        throw new ForbiddenException({
          code: 'CROSS_TENANT_ACCESS_DENIED',
          message: 'Impersonation session cannot switch to another tenant.',
        });
      }
      request.tenantContext = {
        tenantId: targetTenant.id,
        slug: targetTenant.slug,
        status: targetTenant.status,
      };
      actor.permissions = Array.from(new Set([...actor.permissions, 'tenant:dashboard:read', 'tenant:audit:read']));
      return true;
    }

    let membership = null;
    if (requestedSlug) {
      membership = await this.prisma.tenantMembership.findFirst({
        where: {
          userId: actor.id,
          status: 'ACTIVE',
          tenant: { slug: requestedSlug },
        },
        include: {
          tenant: { select: { id: true, slug: true, status: true } },
          roles: {
            include: {
              role: { include: { permissions: { include: { permission: true } } } },
            },
          },
        },
      });
    } else if (actor.tenantId) {
      membership = await this.prisma.tenantMembership.findFirst({
        where: {
          userId: actor.id,
          tenantId: actor.tenantId,
          status: 'ACTIVE',
        },
        include: {
          tenant: { select: { id: true, slug: true, status: true } },
          roles: {
            include: {
              role: { include: { permissions: { include: { permission: true } } } },
            },
          },
        },
      });
    }

    if (!membership) {
      throw new ForbiddenException({
        code: 'TENANT_MEMBERSHIP_REQUIRED',
        message: 'You do not have active membership for the requested tenant.',
      });
    }

    // Enforce tenant lifecycle status
    if (BLOCKED_TENANT_STATUSES.has(membership.tenant.status)) {
      throw new ForbiddenException({
        code: 'TENANT_BLOCKED',
        message: 'This tenant account has been blocked by PIVEXA administration.',
      });
    }

    if (
      RESTRICTED_TENANT_STATUSES.has(membership.tenant.status) &&
      !options.allowSuspended
    ) {
      throw new ForbiddenException({
        code: 'TENANT_SUSPENDED',
        message: 'Tenant access is suspended. Renew or reactivate your subscription to continue.',
      });
    }

    // Bind verified immutable tenant context and tenant-level permissions
    request.tenantContext = {
      tenantId: membership.tenant.id,
      slug: membership.tenant.slug,
      status: membership.tenant.status,
    };

    const mergedPermissions = new Set<string>(actor.permissions);
    if (membership.isOwner) {
      mergedPermissions.add('tenant:*');
    }
    for (const mr of membership.roles) {
      if (mr.role.code === 'STORE_OWNER') {
        mergedPermissions.add('tenant:*');
      }
      for (const rp of mr.role.permissions) {
        if (rp.permission.scope === 'TENANT') {
          mergedPermissions.add(rp.permission.code);
        }
      }
    }
    actor.tenantId = membership.tenant.id;
    actor.permissions = Array.from(mergedPermissions);

    return true;
  }
}
