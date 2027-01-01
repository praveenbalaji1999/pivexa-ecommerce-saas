import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ExecutionContext, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Response } from 'express';
import { TenantMembershipGuard } from '../src/common/guards/tenant-membership.guard';
import { TenantResolutionMiddleware } from '../src/common/middleware/tenant-resolution.middleware';
import { PivexaRequest } from '../src/common/types/request-context.type';
import { PrismaService } from '../src/database/prisma.service';
import { AuditLogsService } from '../src/modules/audit-logs/audit-logs.service';
import { MembershipsService } from '../src/modules/memberships/memberships.service';
import { RolesPermissionsService } from '../src/modules/roles-permissions/roles-permissions.service';
import { TenantDomainsService } from '../src/modules/tenant-domains/tenant-domains.service';

function makeContext(request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('Multi-Tenant Isolation (Tenant A vs Tenant B)', () => {
  const TENANT_A = { id: '11111111-1111-4111-8111-111111111111', slug: 'shop-a', status: 'ACTIVE' };
  const TENANT_B = { id: '22222222-2222-4222-8222-222222222222', slug: 'shop-b', status: 'ACTIVE' };

  it('denies Tenant A user from switching into Tenant B via X-Tenant-Slug header', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({}),
    } as unknown as Reflector;

    const prismaMock = {
      tenantMembership: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const guard = new TenantMembershipGuard(reflector, prismaMock);
    const req: Record<string, unknown> = {
      headers: { 'x-tenant-slug': TENANT_B.slug },
      actor: {
        id: 'owner-a',
        actorType: 'PLATFORM_USER',
        tenantId: TENANT_A.id,
        permissions: [],
      },
    };

    await expect(guard.canActivate(makeContext(req))).rejects.toThrow(ForbiddenException);
  });

  it('ignores forged tenantId in request body/query and binds verified membership tenantId only', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({}),
    } as unknown as Reflector;

    const prismaMock = {
      tenantMembership: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'mem-a',
          tenantId: TENANT_A.id,
          userId: 'owner-a',
          isOwner: true,
          status: 'ACTIVE',
          tenant: TENANT_A,
          roles: [],
        }),
      },
    } as unknown as PrismaService;

    const guard = new TenantMembershipGuard(reflector, prismaMock);
    const req: Record<string, unknown> = {
      headers: {},
      body: { tenantId: TENANT_B.id }, // Forged client-supplied tenantId!
      query: { tenantId: TENANT_B.id },
      actor: {
        id: 'owner-a',
        actorType: 'PLATFORM_USER',
        tenantId: TENANT_A.id,
        permissions: [],
      },
    };

    const allowed = await guard.canActivate(makeContext(req));
    expect(allowed).toBe(true);
    expect((req.tenantContext as { tenantId: string }).tenantId).toBe(TENANT_A.id);
    expect((req.tenantContext as { tenantId: string }).tenantId).not.toBe(TENANT_B.id);
  });

  it('rejects Tenant A customer token against Tenant B storefront domain', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({}),
    } as unknown as Reflector;

    const guard = new TenantMembershipGuard(reflector, {} as PrismaService);
    const req: Record<string, unknown> = {
      headers: {},
      tenantContext: { tenantId: TENANT_B.id, slug: TENANT_B.slug, status: 'ACTIVE' },
      actor: {
        id: 'cust-a',
        actorType: 'CUSTOMER',
        tenantId: TENANT_A.id,
        permissions: ['customer:self'],
      },
    };

    await expect(guard.canActivate(makeContext(req))).rejects.toThrow(ForbiddenException);
  });

  it('blocks suspended tenant on regular routes but allows billing/current when allowSuspended=true', async () => {
    const suspendedTenant = { ...TENANT_A, status: 'SUSPENDED' };
    const prismaMock = {
      tenantMembership: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'mem-a',
          tenantId: suspendedTenant.id,
          userId: 'owner-a',
          isOwner: true,
          status: 'ACTIVE',
          tenant: suspendedTenant,
          roles: [],
        }),
      },
    } as unknown as PrismaService;

    const strictReflector = {
      getAllAndOverride: jest.fn().mockReturnValue({ allowSuspended: false }),
    } as unknown as Reflector;
    const strictGuard = new TenantMembershipGuard(strictReflector, prismaMock);
    await expect(
      strictGuard.canActivate(
        makeContext({
          headers: {},
          actor: { id: 'owner-a', actorType: 'PLATFORM_USER', tenantId: suspendedTenant.id, permissions: [] },
        }),
      ),
    ).rejects.toThrow(ForbiddenException);

    const billingReflector = {
      getAllAndOverride: jest.fn().mockReturnValue({ allowSuspended: true }),
    } as unknown as Reflector;
    const billingGuard = new TenantMembershipGuard(billingReflector, prismaMock);
    const allowed = await billingGuard.canActivate(
      makeContext({
        headers: {},
        actor: { id: 'owner-a', actorType: 'PLATFORM_USER', tenantId: suspendedTenant.id, permissions: [] },
      }),
    );
    expect(allowed).toBe(true);
  });

  it('prevents audited support impersonation session for Tenant A from accessing Tenant B', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({}),
    } as unknown as Reflector;
    const prismaMock = {
      tenant: {
        findUnique: jest.fn<() => Promise<unknown>>().mockResolvedValue(TENANT_A),
      },
    } as unknown as PrismaService;

    const guard = new TenantMembershipGuard(reflector, prismaMock);
    await expect(
      guard.canActivate(
        makeContext({
          headers: { 'x-tenant-slug': TENANT_B.slug },
          actor: {
            id: 'admin-1',
            actorType: 'PLATFORM_USER',
            tenantId: TENANT_A.id,
            impersonatedById: 'admin-1',
            permissions: [],
          },
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('TenantResolutionMiddleware resolves verified active domains and blocks unverified or suspended stores', async () => {
    const prismaMock = {
      tenantDomain: {
        findUnique: jest
          .fn<() => Promise<unknown>>()
          .mockResolvedValueOnce({
            domain: 'shop-a.pivexa.local',
            verifiedAt: new Date(),
            tenant: TENANT_A,
          })
          .mockResolvedValueOnce({
            domain: 'unverified.example.com',
            verifiedAt: null,
            tenant: TENANT_A,
          })
          .mockResolvedValueOnce({
            domain: 'suspended.pivexa.local',
            verifiedAt: new Date(),
            tenant: { ...TENANT_B, status: 'SUSPENDED' },
          }),
      },
    } as unknown as PrismaService;

    const middleware = new TenantResolutionMiddleware(prismaMock);
    const next = jest.fn();

    const okReq = { headers: { 'x-store-domain': 'shop-a.pivexa.local' } } as unknown as PivexaRequest;
    await middleware.use(okReq, {} as Response, next);
    expect(okReq.tenantContext?.tenantId).toBe(TENANT_A.id);
    expect(next).toHaveBeenCalledTimes(1);

    const unverifiedReq = { headers: { 'x-store-domain': 'unverified.example.com' } } as unknown as PivexaRequest;
    await expect(middleware.use(unverifiedReq, {} as Response, next)).rejects.toThrow(ForbiddenException);

    const suspendedReq = { headers: { 'x-store-domain': 'suspended.pivexa.local' } } as unknown as PivexaRequest;
    await expect(middleware.use(suspendedReq, {} as Response, next)).rejects.toThrow(ForbiddenException);
  });

  it('prevents Tenant A from mutating Tenant B domains, staff memberships, roles, or reading Tenant B audit logs', async () => {
    const findFirstNull = jest.fn<() => Promise<unknown>>().mockResolvedValue(null);
    const findManyEmpty = jest.fn<() => Promise<unknown>>().mockResolvedValue([]);
    const auditLogsFindMany = jest.fn<() => Promise<unknown>>().mockResolvedValue([]);
    const auditLogsCount = jest.fn<() => Promise<number>>().mockResolvedValue(0);

    const prismaMock = {
      tenantDomain: { findFirst: findFirstNull },
      tenantMembership: { findFirst: findFirstNull },
      role: { findFirst: findFirstNull, findMany: findManyEmpty },
      auditLog: { findMany: auditLogsFindMany, count: auditLogsCount },
    } as unknown as PrismaService;

    const auditStub = { record: jest.fn() } as unknown as AuditLogsService;
    const domainsService = new TenantDomainsService(prismaMock, auditStub);
    const membershipsService = new MembershipsService(prismaMock, auditStub);
    const rolesService = new RolesPermissionsService(prismaMock, auditStub);
    const auditService = new AuditLogsService(prismaMock);

    // 1. Cross-tenant domain verify/delete rejected
    await expect(domainsService.verifyDomain(TENANT_A.id, 'domain-b-id', 'owner-a')).rejects.toThrow(
      NotFoundException,
    );
    await expect(domainsService.removeDomain(TENANT_A.id, 'domain-b-id', 'owner-a')).rejects.toThrow(
      NotFoundException,
    );

    // 2. Cross-tenant role injection during staff invite rejected
    await expect(
      membershipsService.inviteStaff(TENANT_A.id, 'owner-a', {
        email: 'staff@shop-a.com',
        fullName: 'Staff A',
        roleIds: ['33333333-3333-4333-8333-333333333333'], // Role belonging to Tenant B
      }),
    ).rejects.toThrow(BadRequestException);

    // 3. Cross-tenant staff remove rejected
    await expect(membershipsService.removeStaff(TENANT_A.id, 'mem-b-id', 'owner-a')).rejects.toThrow(
      NotFoundException,
    );

    // 4. Cross-tenant role delete rejected
    await expect(rolesService.deleteTenantRole(TENANT_A.id, 'role-b-id', 'owner-a')).rejects.toThrow(
      NotFoundException,
    );

    // 5. Tenant audit logs force tenantId = TENANT_A.id even when query.tenantId = TENANT_B.id
    await auditService.listTenantLogs(TENANT_A.id, {
      page: 1,
      limit: 20,
      sortOrder: 'desc',
      tenantId: TENANT_B.id, // Attempted cross-tenant filter injection!
    });
    expect(auditLogsFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tenantId: TENANT_A.id }),
      }),
    );
  });
});
