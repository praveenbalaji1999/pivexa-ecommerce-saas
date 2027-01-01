import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActorType, MembershipStatus, RoleScope } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { generateSecureToken, hashPassword } from '../../common/utils/crypto.util';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { InviteStaffDto, UpdateStaffMembershipDto } from './dto/memberships.dto';

@Injectable()
export class MembershipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listStaff(tenantId: string) {
    return this.prisma.tenantMembership.findMany({
      where: { tenantId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            phone: true,
            status: true,
            lastLoginAt: true,
          },
        },
        roles: {
          include: {
            role: { select: { id: true, code: true, name: true } },
          },
        },
      },
      orderBy: [{ isOwner: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async inviteStaff(tenantId: string, actorId: string, dto: InviteStaffDto) {
    const email = dto.email.trim().toLowerCase();

    // Ensure every requested role belongs strictly to THIS tenant (prevent cross-tenant role injection!)
    const validRoles = await this.prisma.role.findMany({
      where: {
        id: { in: dto.roleIds },
        tenantId,
        scope: RoleScope.TENANT,
      },
    });
    if (validRoles.length !== dto.roleIds.length) {
      throw new BadRequestException({
        code: 'INVALID_TENANT_ROLE',
        message: 'One or more role IDs do not belong to this tenant.',
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      let user = await tx.platformUser.findUnique({ where: { email } });
      if (!user) {
        const password = dto.temporaryPassword || generateSecureToken(16);
        user = await tx.platformUser.create({
          data: {
            email,
            fullName: dto.fullName.trim(),
            phone: dto.phone?.trim(),
            passwordHash: hashPassword(password),
            isPlatformAdmin: false,
          },
        });
      }

      const existingMembership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId: user.id } },
      });
      if (existingMembership) {
        throw new ConflictException({
          code: 'STAFF_ALREADY_MEMBER',
          message: 'This user is already a member of your store.',
        });
      }

      const membership = await tx.tenantMembership.create({
        data: {
          tenantId,
          userId: user.id,
          isOwner: false,
          status: MembershipStatus.ACTIVE,
          invitedBy: actorId,
        },
      });

      await tx.membershipRole.createMany({
        data: validRoles.map((r) => ({
          tenantId,
          membershipId: membership.id,
          roleId: r.id,
        })),
      });

      return tx.tenantMembership.findUnique({
        where: { id: membership.id },
        include: {
          user: { select: { id: true, email: true, fullName: true, phone: true } },
          roles: { include: { role: { select: { id: true, code: true, name: true } } } },
        },
      });
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_STAFF_ADDED',
      resourceType: 'TenantMembership',
      resourceId: created?.id ?? null,
      afterJson: { email, roleIds: dto.roleIds },
    });

    return created;
  }

  async updateStaff(
    tenantId: string,
    membershipId: string,
    actorId: string,
    dto: UpdateStaffMembershipDto,
  ) {
    // Strictly scoped to tenantId
    const existing = await this.prisma.tenantMembership.findFirst({
      where: { id: membershipId, tenantId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'MEMBERSHIP_NOT_FOUND',
        message: 'Staff membership not found in this tenant.',
      });
    }

    if (existing.isOwner && dto.status && dto.status !== MembershipStatus.ACTIVE) {
      throw new BadRequestException({
        code: 'CANNOT_SUSPEND_OWNER',
        message: 'Store owner membership cannot be suspended.',
      });
    }

    if (dto.roleIds) {
      const validRoles = await this.prisma.role.findMany({
        where: {
          id: { in: dto.roleIds },
          tenantId,
          scope: RoleScope.TENANT,
        },
      });
      if (validRoles.length !== dto.roleIds.length) {
        throw new BadRequestException({
          code: 'INVALID_TENANT_ROLE',
          message: 'One or more role IDs do not belong to this tenant.',
        });
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.status) {
        await tx.tenantMembership.update({
          where: { id: existing.id },
          data: { status: dto.status },
        });
      }
      if (dto.roleIds) {
        await tx.membershipRole.deleteMany({
          where: { membershipId: existing.id, tenantId },
        });
        await tx.membershipRole.createMany({
          data: dto.roleIds.map((roleId) => ({
            tenantId,
            membershipId: existing.id,
            roleId,
          })),
        });
      }
      return tx.tenantMembership.findUnique({
        where: { id: existing.id },
        include: {
          user: { select: { id: true, email: true, fullName: true, phone: true } },
          roles: { include: { role: { select: { id: true, code: true, name: true } } } },
        },
      });
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_STAFF_UPDATED',
      resourceType: 'TenantMembership',
      resourceId: existing.id,
      afterJson: { status: dto.status ?? existing.status, roleIds: dto.roleIds ?? null },
    });

    return updated;
  }

  async removeStaff(tenantId: string, membershipId: string, actorId: string) {
    const existing = await this.prisma.tenantMembership.findFirst({
      where: { id: membershipId, tenantId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'MEMBERSHIP_NOT_FOUND',
        message: 'Staff membership not found in this tenant.',
      });
    }
    if (existing.isOwner) {
      throw new BadRequestException({
        code: 'CANNOT_REMOVE_OWNER',
        message: 'Store owner membership cannot be deleted.',
      });
    }

    await this.prisma.tenantMembership.delete({ where: { id: existing.id } });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_STAFF_REMOVED',
      resourceType: 'TenantMembership',
      resourceId: existing.id,
    });

    return { deleted: true };
  }
}
