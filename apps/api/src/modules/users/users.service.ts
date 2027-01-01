import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActorType, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { buildPaginatedResult, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { hashPassword, verifyPassword } from '../../common/utils/crypto.util';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  ChangePasswordDto,
  CreatePlatformUserDto,
  UpdateProfileDto,
  UpdateUserStatusDto,
} from './dto/users.dto';

const USER_PUBLIC_SELECT = {
  id: true,
  email: true,
  phone: true,
  fullName: true,
  isPlatformAdmin: true,
  status: true,
  emailVerifiedAt: true,
  phoneVerifiedAt: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getMe(userId: string) {
    const user = await this.prisma.platformUser.findUnique({
      where: { id: userId },
      select: {
        ...USER_PUBLIC_SELECT,
        memberships: {
          where: { status: 'ACTIVE' },
          include: {
            tenant: { select: { id: true, slug: true, businessName: true, status: true } },
            roles: { include: { role: { select: { id: true, code: true, name: true } } } },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User account not found.' });
    }
    return user;
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    return this.prisma.platformUser.update({
      where: { id: userId },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
      },
      select: USER_PUBLIC_SELECT,
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<{ changed: true }> {
    const user = await this.prisma.platformUser.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User account not found.' });
    }
    if (!verifyPassword(dto.currentPassword, user.passwordHash)) {
      throw new BadRequestException({
        code: 'CURRENT_PASSWORD_INVALID',
        message: 'Current password is incorrect.',
      });
    }

    await this.prisma.$transaction([
      this.prisma.platformUser.update({
        where: { id: userId },
        data: { passwordHash: hashPassword(dto.newPassword) },
      }),
      this.prisma.userSession.updateMany({
        where: { platformUserId: userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.auditLogs.record({
      actorType: ActorType.PLATFORM_USER,
      actorId: userId,
      action: 'USER_PASSWORD_CHANGED',
      resourceType: 'PlatformUser',
      resourceId: userId,
    });

    return { changed: true };
  }

  async listPlatformUsers(query: PaginationQueryDto) {
    const where: Prisma.PlatformUserWhereInput = query.search
      ? {
          OR: [
            { email: { contains: query.search, mode: 'insensitive' } },
            { fullName: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.platformUser.findMany({
        where,
        select: USER_PUBLIC_SELECT,
        orderBy: { createdAt: query.sortOrder },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.platformUser.count({ where }),
    ]);

    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async createPlatformUser(actorId: string, dto: CreatePlatformUserDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.platformUser.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'A user with this email already exists.',
      });
    }

    const created = await this.prisma.platformUser.create({
      data: {
        email,
        fullName: dto.fullName.trim(),
        phone: dto.phone?.trim(),
        passwordHash: hashPassword(dto.password),
        isPlatformAdmin: dto.isPlatformAdmin ?? false,
      },
      select: USER_PUBLIC_SELECT,
    });

    await this.auditLogs.record({
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'PLATFORM_USER_CREATED',
      resourceType: 'PlatformUser',
      resourceId: created.id,
      afterJson: { email: created.email, isPlatformAdmin: created.isPlatformAdmin },
    });

    return created;
  }

  async updateUserStatus(actorId: string, targetUserId: string, dto: UpdateUserStatusDto) {
    if (actorId === targetUserId && dto.status !== 'ACTIVE') {
      throw new BadRequestException({
        code: 'CANNOT_SUSPEND_SELF',
        message: 'You cannot suspend or disable your own account.',
      });
    }

    const existing = await this.prisma.platformUser.findUnique({ where: { id: targetUserId } });
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found.' });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.platformUser.update({
        where: { id: targetUserId },
        data: { status: dto.status },
        select: USER_PUBLIC_SELECT,
      });

      if (dto.status !== 'ACTIVE') {
        await tx.userSession.updateMany({
          where: { platformUserId: targetUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      return user;
    });

    await this.auditLogs.record({
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'PLATFORM_USER_STATUS_UPDATED',
      resourceType: 'PlatformUser',
      resourceId: targetUserId,
      beforeJson: { status: existing.status },
      afterJson: { status: dto.status },
    });

    return updated;
  }
}
