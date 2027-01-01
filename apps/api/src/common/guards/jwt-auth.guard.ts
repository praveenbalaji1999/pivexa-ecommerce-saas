import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../database/prisma.service';
import { IS_PUBLIC_KEY } from '../decorators/auth.decorators';
import { AuthenticatedActor, PivexaRequest } from '../types/request-context.type';

export interface AccessTokenPayload {
  sub: string;
  actorType: 'PLATFORM_USER' | 'CUSTOMER';
  email: string;
  sid: string;
  tid?: string;
  isPlatformAdmin?: boolean;
  impersonatedById?: string;
  impersonationSessionId?: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<PivexaRequest>();
    const token = this.extractBearerToken(request);
    if (!token) {
      throw new UnauthorizedException({
        code: 'AUTH_TOKEN_MISSING',
        message: 'Authentication token is required.',
      });
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: this.configService.get<string>('jwt.accessSecret'),
      });
    } catch {
      throw new UnauthorizedException({
        code: 'AUTH_TOKEN_INVALID',
        message: 'Authentication token is invalid or expired.',
      });
    }

    // Verify active non-revoked session
    const session = await this.prisma.userSession.findUnique({
      where: { id: payload.sid },
      select: { id: true, revokedAt: true, expiresAt: true },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException({
        code: 'SESSION_REVOKED',
        message: 'Session has expired or been revoked.',
      });
    }

    if (payload.actorType === 'PLATFORM_USER') {
      const user = await this.prisma.platformUser.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          email: true,
          status: true,
          isPlatformAdmin: true,
          platformRoles: {
            include: {
              role: {
                include: {
                  permissions: { include: { permission: true } },
                },
              },
            },
          },
        },
      });

      if (!user || user.status !== 'ACTIVE') {
        throw new UnauthorizedException({
          code: 'USER_INACTIVE',
          message: 'Account is inactive or suspended.',
        });
      }

      const platformPermissions = new Set<string>();
      for (const ur of user.platformRoles) {
        if (ur.role.code === 'PLATFORM_SUPER_ADMIN') {
          platformPermissions.add('platform:*');
        }
        for (const rp of ur.role.permissions) {
          platformPermissions.add(rp.permission.code);
        }
      }

      // If impersonating, validate SupportImpersonationSession is active and unexpired
      if (payload.impersonatedById && payload.impersonationSessionId) {
        const imp = await this.prisma.supportImpersonationSession.findUnique({
          where: { id: payload.impersonationSessionId },
        });
        if (!imp || imp.endedAt || imp.expiresAt < new Date() || imp.targetTenantId !== payload.tid) {
          throw new UnauthorizedException({
            code: 'IMPERSONATION_EXPIRED',
            message: 'Audited support impersonation session is no longer valid.',
          });
        }
      }

      const actor: AuthenticatedActor = {
        id: user.id,
        actorType: 'PLATFORM_USER',
        email: user.email,
        tenantId: payload.tid,
        sessionId: payload.sid,
        isPlatformAdmin: user.isPlatformAdmin,
        impersonatedById: payload.impersonatedById,
        permissions: Array.from(platformPermissions),
      };
      request.actor = actor;
      return true;
    }

    // Customer actor
    const customer = await this.prisma.customer.findUnique({
      where: { id: payload.sub },
      select: { id: true, tenantId: true, email: true, status: true },
    });

    if (!customer || customer.status !== 'ACTIVE' || customer.tenantId !== payload.tid) {
      throw new UnauthorizedException({
        code: 'CUSTOMER_INACTIVE',
        message: 'Customer account is invalid or blocked.',
      });
    }

    request.actor = {
      id: customer.id,
      actorType: 'CUSTOMER',
      email: customer.email,
      tenantId: customer.tenantId,
      sessionId: payload.sid,
      permissions: ['customer:self'],
    };
    return true;
  }

  private extractBearerToken(request: PivexaRequest): string | undefined {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return undefined;
    }
    return authHeader.slice(7).trim();
  }
}
