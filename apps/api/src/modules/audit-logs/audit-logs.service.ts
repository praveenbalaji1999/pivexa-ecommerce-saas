import { Injectable, Logger } from '@nestjs/common';
import { ActorType, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.dto';

export interface RecordAuditLogInput {
  tenantId?: string | null;
  actorType: ActorType;
  actorId?: string | null;
  impersonatedById?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  beforeJson?: Prisma.InputJsonValue | null;
  afterJson?: Prisma.InputJsonValue | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

@Injectable()
export class AuditLogsService {
  private readonly logger = new Logger(AuditLogsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(input: RecordAuditLogInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          tenantId: input.tenantId ?? null,
          actorType: input.actorType,
          actorId: input.actorId ?? null,
          impersonatedById: input.impersonatedById ?? null,
          action: input.action,
          resourceType: input.resourceType,
          resourceId: input.resourceId ?? null,
          beforeJson: input.beforeJson ?? Prisma.JsonNull,
          afterJson: input.afterJson ?? Prisma.JsonNull,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
          requestId: input.requestId ?? null,
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to write audit log (${input.action}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async listPlatformLogs(query: ListAuditLogsQueryDto) {
    const where: Prisma.AuditLogWhereInput = {
      ...(query.tenantId ? { tenantId: query.tenantId } : {}),
      ...(query.action ? { action: { contains: query.action, mode: 'insensitive' } } : {}),
      ...(query.resourceType
        ? { resourceType: { equals: query.resourceType, mode: 'insensitive' } }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  /**
   * Strictly scoped to the verified tenantId — ignores any tenantId passed in query params.
   */
  async listTenantLogs(tenantId: string, query: ListAuditLogsQueryDto) {
    const where: Prisma.AuditLogWhereInput = {
      tenantId,
      ...(query.action ? { action: { contains: query.action, mode: 'insensitive' } } : {}),
      ...(query.resourceType
        ? { resourceType: { equals: query.resourceType, mode: 'insensitive' } }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return buildPaginatedResult(items, total, query.page, query.limit);
  }
}
