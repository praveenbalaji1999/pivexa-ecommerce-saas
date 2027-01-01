import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActorType, RoleScope } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CreateTenantRoleDto, UpdateTenantRoleDto } from './dto/roles-permissions.dto';

@Injectable()
export class RolesPermissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listTenantPermissions() {
    return this.prisma.permission.findMany({
      where: { scope: RoleScope.TENANT },
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
    });
  }

  async listAllPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ scope: 'asc' }, { module: 'asc' }, { code: 'asc' }],
    });
  }

  async listTenantRoles(tenantId: string) {
    return this.prisma.role.findMany({
      where: { tenantId, scope: RoleScope.TENANT },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { membershipRoles: true } },
      },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
  }

  async createTenantRole(tenantId: string, actorId: string, dto: CreateTenantRoleDto) {
    const normalizedCode = dto.code.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_');

    const existing = await this.prisma.role.findUnique({
      where: { tenantId_code: { tenantId, code: normalizedCode } },
    });
    if (existing) {
      throw new ConflictException({
        code: 'ROLE_CODE_EXISTS',
        message: 'A role with this code already exists in your store.',
      });
    }

    // Security invariant: TENANT roles may ONLY receive TENANT-scoped permissions!
    const validPerms = await this.prisma.permission.findMany({
      where: {
        code: { in: dto.permissionCodes },
        scope: RoleScope.TENANT,
      },
    });
    if (validPerms.length !== new Set(dto.permissionCodes).size) {
      throw new BadRequestException({
        code: 'INVALID_TENANT_PERMISSIONS',
        message: 'Tenant roles can only be assigned valid tenant-scoped permissions.',
      });
    }

    const role = await this.prisma.$transaction(async (tx) => {
      const created = await tx.role.create({
        data: {
          tenantId,
          code: normalizedCode,
          name: dto.name.trim(),
          description: dto.description?.trim(),
          scope: RoleScope.TENANT,
          isSystem: false,
        },
      });
      await tx.rolePermission.createMany({
        data: validPerms.map((p) => ({ roleId: created.id, permissionId: p.id })),
      });
      return tx.role.findUnique({
        where: { id: created.id },
        include: { permissions: { include: { permission: true } } },
      });
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_ROLE_CREATED',
      resourceType: 'Role',
      resourceId: role?.id ?? null,
      afterJson: { code: normalizedCode, permissionCodes: dto.permissionCodes },
    });

    return role;
  }

  async updateTenantRole(
    tenantId: string,
    roleId: string,
    actorId: string,
    dto: UpdateTenantRoleDto,
  ) {
    const existing = await this.prisma.role.findFirst({
      where: { id: roleId, tenantId, scope: RoleScope.TENANT },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'ROLE_NOT_FOUND',
        message: 'Role not found in this tenant.',
      });
    }
    if (existing.code === 'STORE_OWNER') {
      throw new BadRequestException({
        code: 'CANNOT_MODIFY_OWNER_ROLE',
        message: 'System Store Owner role cannot be modified.',
      });
    }

    let validPerms: Array<{ id: string }> | undefined;
    if (dto.permissionCodes) {
      validPerms = await this.prisma.permission.findMany({
        where: {
          code: { in: dto.permissionCodes },
          scope: RoleScope.TENANT,
        },
        select: { id: true },
      });
      if (validPerms.length !== new Set(dto.permissionCodes).size) {
        throw new BadRequestException({
          code: 'INVALID_TENANT_PERMISSIONS',
          message: 'Tenant roles can only be assigned valid tenant-scoped permissions.',
        });
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.role.update({
        where: { id: existing.id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        },
      });
      if (validPerms) {
        await tx.rolePermission.deleteMany({ where: { roleId: existing.id } });
        await tx.rolePermission.createMany({
          data: validPerms.map((p) => ({ roleId: existing.id, permissionId: p.id })),
        });
      }
      return tx.role.findUnique({
        where: { id: existing.id },
        include: { permissions: { include: { permission: true } } },
      });
    });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_ROLE_UPDATED',
      resourceType: 'Role',
      resourceId: existing.id,
      afterJson: { name: updated?.name, permissionCodes: dto.permissionCodes ?? null },
    });

    return updated;
  }

  async deleteTenantRole(tenantId: string, roleId: string, actorId: string) {
    const existing = await this.prisma.role.findFirst({
      where: { id: roleId, tenantId, scope: RoleScope.TENANT },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'ROLE_NOT_FOUND',
        message: 'Role not found in this tenant.',
      });
    }
    if (existing.isSystem) {
      throw new BadRequestException({
        code: 'CANNOT_DELETE_SYSTEM_ROLE',
        message: 'System roles cannot be deleted.',
      });
    }

    await this.prisma.role.delete({ where: { id: existing.id } });

    await this.auditLogs.record({
      tenantId,
      actorType: ActorType.PLATFORM_USER,
      actorId,
      action: 'TENANT_ROLE_DELETED',
      resourceType: 'Role',
      resourceId: existing.id,
      beforeJson: { code: existing.code, name: existing.name },
    });

    return { deleted: true };
  }
}
