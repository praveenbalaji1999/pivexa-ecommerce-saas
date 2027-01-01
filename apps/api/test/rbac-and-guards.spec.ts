import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '../src/common/guards/permissions.guard';
import { PlatformOnlyGuard } from '../src/common/guards/platform-only.guard';
import { RolesPermissionsService } from '../src/modules/roles-permissions/roles-permissions.service';
import { PrismaService } from '../src/database/prisma.service';
import { AuditLogsService } from '../src/modules/audit-logs/audit-logs.service';

function makeContext(request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('RBAC Guards & Privilege Escalation Prevention', () => {
  it('PlatformOnlyGuard blocks non-admin tenant owners and customers', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(true),
    } as unknown as Reflector;
    const guard = new PlatformOnlyGuard(reflector);

    expect(() =>
      guard.canActivate(
        makeContext({
          actor: { id: 'u1', actorType: 'PLATFORM_USER', isPlatformAdmin: false, permissions: ['tenant:*'] },
        }),
      ),
    ).toThrow(ForbiddenException);

    expect(() =>
      guard.canActivate(
        makeContext({
          actor: { id: 'c1', actorType: 'CUSTOMER', isPlatformAdmin: false, permissions: ['customer:self'] },
        }),
      ),
    ).toThrow(ForbiddenException);

    expect(
      guard.canActivate(
        makeContext({
          actor: { id: 'admin', actorType: 'PLATFORM_USER', isPlatformAdmin: true, permissions: ['platform:*'] },
        }),
      ),
    ).toBe(true);
  });

  it('PermissionsGuard prevents tenant:* wildcard from granting platform:* permissions', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['platform:tenants:write']),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    expect(() =>
      guard.canActivate(
        makeContext({
          actor: { id: 'owner-a', actorType: 'PLATFORM_USER', permissions: ['tenant:*'] },
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('PermissionsGuard enforces granular tenant permissions', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['tenant:orders:refund']),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    expect(() =>
      guard.canActivate(
        makeContext({
          actor: { id: 'staff-1', actorType: 'PLATFORM_USER', permissions: ['tenant:orders:read'] },
        }),
      ),
    ).toThrow(ForbiddenException);

    expect(
      guard.canActivate(
        makeContext({
          actor: {
            id: 'staff-2',
            actorType: 'PLATFORM_USER',
            permissions: ['tenant:orders:read', 'tenant:orders:refund'],
          },
        }),
      ),
    ).toBe(true);
  });

  it('RolesPermissionsService rejects assigning PLATFORM permissions to a TENANT role', async () => {
    const prismaMock = {
      role: {
        findUnique: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
      },
      permission: {
        findMany: jest.fn<() => Promise<unknown>>().mockResolvedValue([{ id: 'p-1', code: 'tenant:orders:read' }]),
      },
    } as unknown as PrismaService;

    const service = new RolesPermissionsService(
      prismaMock,
      { record: jest.fn() } as unknown as AuditLogsService,
    );

    await expect(
      service.createTenantRole('tenant-a', 'owner-a', {
        code: 'FAKE_SUPER',
        name: 'Fake Super Admin',
        permissionCodes: ['tenant:orders:read', 'platform:tenants:write'],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('RolesPermissionsService prevents deleting system roles', async () => {
    const prismaMock = {
      role: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'role-sys',
          tenantId: 'tenant-a',
          code: 'STORE_MANAGER',
          isSystem: true,
        }),
      },
    } as unknown as PrismaService;

    const service = new RolesPermissionsService(
      prismaMock,
      { record: jest.fn() } as unknown as AuditLogsService,
    );

    await expect(service.deleteTenantRole('tenant-a', 'role-sys', 'owner-a')).rejects.toThrow(
      BadRequestException,
    );
  });
});
