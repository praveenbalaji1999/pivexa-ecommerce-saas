import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ActorType, VerificationTokenType } from '@prisma/client';
import * as crypto from 'node:crypto';
import { AuthTokensDto } from '@pivexa/api-contracts';
import { PrismaService } from '../../database/prisma.service';
import {
  generateSecureToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from '../../common/utils/crypto.util';
import { AccessTokenPayload } from '../../common/guards/jwt-auth.guard';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  ResetPasswordDto,
  SwitchTenantDto,
  VerifyEmailDto,
} from './dto/auth.dto';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async login(dto: LoginDto, meta: RequestMeta) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.platformUser.findUnique({
      where: { email },
      include: {
        memberships: {
          where: { status: 'ACTIVE' },
          include: { tenant: { select: { id: true, slug: true, businessName: true, status: true } } },
        },
      },
    });

    if (!user || !verifyPassword(dto.password, user.passwordHash)) {
      await this.auditLogs.record({
        actorType: ActorType.SYSTEM,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'PlatformUser',
        afterJson: { email },
        ...meta,
      });
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException({
        code: 'USER_SUSPENDED',
        message: 'Your account is suspended or disabled.',
      });
    }

    let activeTenantId: string | undefined;
    if (dto.tenantSlug) {
      const match = user.memberships.find(
        (m) => m.tenant.slug === dto.tenantSlug!.trim().toLowerCase(),
      );
      if (!match) {
        throw new ForbiddenException({
          code: 'TENANT_MEMBERSHIP_REQUIRED',
          message: 'No active membership found for the specified tenant.',
        });
      }
      activeTenantId = match.tenantId;
    } else if (!user.isPlatformAdmin && user.memberships.length > 0) {
      activeTenantId = user.memberships[0].tenantId;
    }

    await this.prisma.platformUser.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await this.issueSessionTokens({
      userId: user.id,
      email: user.email,
      isPlatformAdmin: user.isPlatformAdmin,
      tenantId: activeTenantId,
      meta,
    });

    await this.auditLogs.record({
      tenantId: activeTenantId ?? null,
      actorType: ActorType.PLATFORM_USER,
      actorId: user.id,
      action: 'AUTH_LOGIN_SUCCESS',
      resourceType: 'PlatformUser',
      resourceId: user.id,
      ...meta,
    });

    return {
      tokens,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        isPlatformAdmin: user.isPlatformAdmin,
        emailVerified: Boolean(user.emailVerifiedAt),
        activeTenantId,
        memberships: user.memberships.map((m) => ({
          tenantId: m.tenant.id,
          slug: m.tenant.slug,
          businessName: m.tenant.businessName,
          status: m.tenant.status,
          isOwner: m.isOwner,
        })),
      },
    };
  }

  /**
   * Implements refresh-token rotation with reuse detection:
   * If a previously rotated/revoked refresh token is presented, the entire
   * token family is immediately revoked to contain potential token theft.
   */
  async refresh(dto: RefreshTokenDto, meta: RequestMeta): Promise<AuthTokensDto> {
    const tokenHash = sha256Hex(dto.refreshToken);
    const existing = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { platformUser: true },
    });

    if (!existing) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'Invalid refresh token.',
      });
    }

    if (existing.revokedAt) {
      // Reuse of a rotated/revoked refresh token -> revoke entire session family!
      await this.prisma.userSession.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.auditLogs.record({
        tenantId: existing.tenantId,
        actorType: ActorType.SYSTEM,
        actorId: existing.platformUserId ?? existing.customerId,
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        resourceType: 'UserSession',
        resourceId: existing.id,
        afterJson: { familyId: existing.familyId },
        ...meta,
      });

      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_REUSE_DETECTED',
        message: 'Refresh token reuse detected. All sessions in this family were revoked.',
      });
    }

    if (existing.expiresAt < new Date()) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Refresh token has expired.',
      });
    }

    if (!existing.platformUser || existing.platformUser.status !== 'ACTIVE') {
      throw new UnauthorizedException({
        code: 'USER_INACTIVE',
        message: 'Account is no longer active.',
      });
    }

    // Rotate: revoke old session and create successor in same familyId
    const rawRefreshToken = generateSecureToken(48);
    const newHash = sha256Hex(rawRefreshToken);
    const expiresAt = this.computeRefreshExpiry();

    const [, newSession] = await this.prisma.$transaction([
      this.prisma.userSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      }),
      this.prisma.userSession.create({
        data: {
          platformUserId: existing.platformUserId,
          tenantId: existing.tenantId,
          refreshTokenHash: newHash,
          familyId: existing.familyId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          expiresAt,
        },
      }),
    ]);

    const accessToken = await this.signAccessToken({
      sub: existing.platformUser.id,
      actorType: 'PLATFORM_USER',
      email: existing.platformUser.email,
      sid: newSession.id,
      tid: existing.tenantId ?? undefined,
      isPlatformAdmin: existing.platformUser.isPlatformAdmin,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      tokenType: 'Bearer',
      expiresIn: this.configService.get<string>('jwt.accessExpiresIn', '15m'),
    };
  }

  async switchTenant(userId: string, currentSessionId: string, dto: SwitchTenantDto, meta: RequestMeta) {
    const slug = dto.tenantSlug.trim().toLowerCase();
    const membership = await this.prisma.tenantMembership.findFirst({
      where: {
        userId,
        status: 'ACTIVE',
        tenant: { slug },
      },
      include: {
        user: true,
        tenant: { select: { id: true, slug: true, businessName: true, status: true } },
      },
    });

    if (!membership) {
      throw new ForbiddenException({
        code: 'TENANT_MEMBERSHIP_REQUIRED',
        message: 'You do not have active membership in that tenant.',
      });
    }

    // Revoke previous session and issue tenant-scoped tokens
    await this.prisma.userSession.updateMany({
      where: { id: currentSessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueSessionTokens({
      userId: membership.user.id,
      email: membership.user.email,
      isPlatformAdmin: membership.user.isPlatformAdmin,
      tenantId: membership.tenant.id,
      meta,
    });

    return {
      tokens,
      tenant: membership.tenant,
    };
  }

  async logout(sessionId: string, actorId: string, meta: RequestMeta): Promise<{ revoked: true }> {
    await this.prisma.userSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.auditLogs.record({
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'AUTH_LOGOUT',
      resourceType: 'UserSession',
      resourceId: sessionId,
      ...meta,
    });

    return { revoked: true };
  }

  async logoutAll(actorId: string, meta: RequestMeta): Promise<{ revokedCount: number }> {
    const result = await this.prisma.userSession.updateMany({
      where: { platformUserId: actorId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.auditLogs.record({
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'AUTH_LOGOUT_ALL',
      resourceType: 'PlatformUser',
      resourceId: actorId,
      afterJson: { revokedCount: result.count },
      ...meta,
    });

    return { revokedCount: result.count };
  }

  async listSessions(actorId: string) {
    return this.prisma.userSession.findMany({
      where: {
        platformUserId: actorId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        tenantId: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeSession(actorId: string, targetSessionId: string): Promise<{ revoked: true }> {
    const updated = await this.prisma.userSession.updateMany({
      where: {
        id: targetSessionId,
        platformUserId: actorId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    if (updated.count === 0) {
      throw new ForbiddenException({
        code: 'SESSION_NOT_FOUND',
        message: 'Session not found or does not belong to your account.',
      });
    }

    return { revoked: true };
  }

  async forgotPassword(dto: ForgotPasswordDto, meta: RequestMeta) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.platformUser.findUnique({ where: { email } });

    // Always return generic confirmation to prevent account enumeration
    if (!user) {
      return {
        message: 'If an account with that email exists, password reset instructions have been issued.',
      };
    }

    const rawToken = generateSecureToken(32);
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await this.prisma.verificationToken.create({
      data: {
        platformUserId: user.id,
        type: VerificationTokenType.PASSWORD_RESET,
        tokenHash,
        expiresAt,
      },
    });

    await this.auditLogs.record({
      actorType: ActorType.PLATFORM_USER,
      actorId: user.id,
      action: 'AUTH_PASSWORD_RESET_REQUESTED',
      resourceType: 'PlatformUser',
      resourceId: user.id,
      ...meta,
    });

    const isDev = this.configService.get<string>('nodeEnv') === 'development';
    return {
      message: 'If an account with that email exists, password reset instructions have been issued.',
      ...(isDev ? { devResetToken: rawToken } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto, meta: RequestMeta): Promise<{ reset: true }> {
    const tokenHash = sha256Hex(dto.token);
    const record = await this.prisma.verificationToken.findUnique({
      where: { tokenHash },
    });

    if (
      !record ||
      record.type !== VerificationTokenType.PASSWORD_RESET ||
      record.consumedAt ||
      record.expiresAt < new Date() ||
      !record.platformUserId
    ) {
      throw new BadRequestException({
        code: 'INVALID_RESET_TOKEN',
        message: 'Password reset token is invalid or expired.',
      });
    }

    const newHash = hashPassword(dto.newPassword);
    await this.prisma.$transaction([
      this.prisma.platformUser.update({
        where: { id: record.platformUserId },
        data: { passwordHash: newHash },
      }),
      this.prisma.verificationToken.update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      }),
      this.prisma.userSession.updateMany({
        where: { platformUserId: record.platformUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.auditLogs.record({
      actorType: ActorType.PLATFORM_USER,
      actorId: record.platformUserId,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      resourceType: 'PlatformUser',
      resourceId: record.platformUserId,
      ...meta,
    });

    return { reset: true };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<{ verified: true }> {
    const tokenHash = sha256Hex(dto.token);
    const record = await this.prisma.verificationToken.findUnique({
      where: { tokenHash },
    });

    if (
      !record ||
      record.type !== VerificationTokenType.EMAIL_VERIFY ||
      record.consumedAt ||
      record.expiresAt < new Date() ||
      !record.platformUserId
    ) {
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_TOKEN',
        message: 'Email verification token is invalid or expired.',
      });
    }

    await this.prisma.$transaction([
      this.prisma.platformUser.update({
        where: { id: record.platformUserId },
        data: { emailVerifiedAt: new Date() },
      }),
      this.prisma.verificationToken.update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      }),
    ]);

    return { verified: true };
  }

  async issueSessionTokens(params: {
    userId: string;
    email: string;
    isPlatformAdmin: boolean;
    tenantId?: string;
    impersonatedById?: string;
    impersonationSessionId?: string;
    meta: RequestMeta;
  }): Promise<AuthTokensDto> {
    const rawRefreshToken = generateSecureToken(48);
    const refreshTokenHash = sha256Hex(rawRefreshToken);
    const familyId = crypto.randomUUID();
    const expiresAt = this.computeRefreshExpiry();

    const session = await this.prisma.userSession.create({
      data: {
        platformUserId: params.userId,
        tenantId: params.tenantId ?? null,
        refreshTokenHash,
        familyId,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
        expiresAt,
      },
    });

    const accessToken = await this.signAccessToken({
      sub: params.userId,
      actorType: 'PLATFORM_USER',
      email: params.email,
      sid: session.id,
      tid: params.tenantId,
      isPlatformAdmin: params.isPlatformAdmin,
      impersonatedById: params.impersonatedById,
      impersonationSessionId: params.impersonationSessionId,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      tokenType: 'Bearer',
      expiresIn: this.configService.get<string>('jwt.accessExpiresIn', '15m'),
    };
  }

  private async signAccessToken(payload: AccessTokenPayload): Promise<string> {
    return this.jwtService.signAsync(payload as unknown as Record<string, unknown>, {
      secret: this.configService.get<string>('jwt.accessSecret'),
      expiresIn: this.configService.get<string>('jwt.accessExpiresIn', '15m') as unknown as number,
    });
  }

  private computeRefreshExpiry(): Date {
    // 7 days default refresh session lifetime
    return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  }
}
