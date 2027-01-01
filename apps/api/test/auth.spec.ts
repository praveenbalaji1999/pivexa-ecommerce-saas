import { describe, expect, it, jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../src/modules/auth/auth.service';
import { hashPassword, sha256Hex, verifyPassword } from '../src/common/utils/crypto.util';
import { PrismaService } from '../src/database/prisma.service';
import { AuditLogsService } from '../src/modules/audit-logs/audit-logs.service';

describe('Crypto Utils & AuthService', () => {
  it('hashes passwords with unique random salts and verifies timing-safely', () => {
    const h1 = hashPassword('StrongPass!123');
    const h2 = hashPassword('StrongPass!123');

    expect(h1).not.toBe(h2);
    expect(verifyPassword('StrongPass!123', h1)).toBe(true);
    expect(verifyPassword('WrongPass!123', h1)).toBe(false);
    expect(verifyPassword('StrongPass!123', 'invalid-hash')).toBe(false);
  });

  it('logs in valid user, issues tokens, and records audit log', async () => {
    const passwordHash = hashPassword('Secret!234');
    const auditRecord = jest.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined);
    const prismaMock = {
      platformUser: {
        findUnique: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'user-1',
          email: 'owner@shop-a.com',
          fullName: 'Owner A',
          phone: '9999999999',
          passwordHash,
          isPlatformAdmin: false,
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
          memberships: [
            {
              tenantId: 'tenant-a',
              isOwner: true,
              tenant: { id: 'tenant-a', slug: 'shop-a', businessName: 'Shop A', status: 'ACTIVE' },
            },
          ],
        }),
        update: jest.fn<() => Promise<unknown>>().mockResolvedValue({}),
      },
      userSession: {
        create: jest.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'session-1' }),
      },
    } as unknown as PrismaService;

    const authService = new AuthService(
      prismaMock,
      new JwtService(),
      new ConfigService({ jwt: { accessSecret: 'test-access-secret', accessExpiresIn: '15m' } }),
      { record: auditRecord } as unknown as AuditLogsService,
    );

    const result = await authService.login(
      { email: 'owner@shop-a.com', password: 'Secret!234' },
      { ipAddress: '127.0.0.1', requestId: 'req-1' },
    );

    expect(result.tokens.accessToken).toBeTruthy();
    expect(result.tokens.refreshToken).toBeTruthy();
    expect(result.user.activeTenantId).toBe('tenant-a');
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_LOGIN_SUCCESS', tenantId: 'tenant-a' }),
    );
  });

  it('detects refresh-token reuse and revokes the entire session family', async () => {
    const rawToken = 'reused-refresh-token-value-1234567890';
    const tokenHash = sha256Hex(rawToken);
    const updateMany = jest.fn<() => Promise<unknown>>().mockResolvedValue({ count: 2 });
    const auditRecord = jest.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined);

    const prismaMock = {
      userSession: {
        findUnique: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'old-session',
          platformUserId: 'user-1',
          tenantId: 'tenant-a',
          refreshTokenHash: tokenHash,
          familyId: 'family-xyz',
          revokedAt: new Date(Date.now() - 5000),
          expiresAt: new Date(Date.now() + 60_000),
          platformUser: { id: 'user-1', email: 'owner@shop-a.com', status: 'ACTIVE', isPlatformAdmin: false },
        }),
        updateMany,
      },
    } as unknown as PrismaService;

    const authService = new AuthService(
      prismaMock,
      new JwtService(),
      new ConfigService({ jwt: { accessSecret: 'test-secret', accessExpiresIn: '15m' } }),
      { record: auditRecord } as unknown as AuditLogsService,
    );

    await expect(
      authService.refresh({ refreshToken: rawToken }, { ipAddress: '10.0.0.1' }),
    ).rejects.toThrow(UnauthorizedException);

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { familyId: 'family-xyz', revokedAt: null },
      }),
    );
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        tenantId: 'tenant-a',
      }),
    );
  });

  it('rotates valid refresh token within the same session family', async () => {
    const rawToken = 'valid-refresh-token-value-1234567890';
    const tokenHash = sha256Hex(rawToken);
    const txSpy = jest
      .fn<() => Promise<unknown>>()
      .mockResolvedValue([{}, { id: 'new-session-2' }]);

    const prismaMock = {
      userSession: {
        findUnique: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'session-1',
          platformUserId: 'user-1',
          tenantId: 'tenant-a',
          refreshTokenHash: tokenHash,
          familyId: 'family-abc',
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
          platformUser: { id: 'user-1', email: 'owner@shop-a.com', status: 'ACTIVE', isPlatformAdmin: false },
        }),
        update: jest.fn(),
        create: jest.fn(),
      },
      $transaction: txSpy,
    } as unknown as PrismaService;

    const authService = new AuthService(
      prismaMock,
      new JwtService(),
      new ConfigService({ jwt: { accessSecret: 'test-secret', accessExpiresIn: '15m' } }),
      { record: jest.fn() } as unknown as AuditLogsService,
    );

    const rotated = await authService.refresh({ refreshToken: rawToken }, {});
    expect(rotated.accessToken).toBeTruthy();
    expect(rotated.refreshToken).not.toBe(rawToken);
    expect(txSpy).toHaveBeenCalledTimes(1);
  });
});
