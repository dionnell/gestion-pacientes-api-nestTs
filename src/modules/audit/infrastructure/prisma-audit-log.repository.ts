import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import type {
  AuditAction,
  AuditEvent,
  AuditMetadata,
  NewAuditEntry,
} from '../domain/audit-entry';
import { AuditLogRepository } from '../domain/audit-log.repository';

interface AuditRow {
  id: string;
  action: AuditAction;
  metadata: unknown;
  createdAt: Date;
  user: { firstName: string; lastName: string } | null;
}

function toMetadata(value: unknown): AuditMetadata | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as AuditMetadata)
    : null;
}

const MAX_EVENTS = 200;

@Injectable()
export class PrismaAuditLogRepository implements AuditLogRepository {
  constructor(private readonly prisma: PrismaService) {}

  async record(organizationId: string, entry: NewAuditEntry): Promise<void> {
    await this.prisma.forTenant(organizationId).auditLog.create({
      data: {
        organizationId,
        userId: entry.userId,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        ...(entry.metadata && { metadata: entry.metadata }),
      },
    });
  }

  async listForEntity(
    organizationId: string,
    entity: string,
    entityId: string,
  ): Promise<AuditEvent[]> {
    const rows: AuditRow[] = await this.prisma
      .forTenant(organizationId)
      .auditLog.findMany({
        where: { entity, entityId },
        orderBy: { createdAt: 'desc' },
        take: MAX_EVENTS,
        select: {
          id: true,
          action: true,
          metadata: true,
          createdAt: true,
          user: { select: { firstName: true, lastName: true } },
        },
      });

    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      createdAt: row.createdAt,
      metadata: toMetadata(row.metadata),
      userName: row.user ? `${row.user.firstName} ${row.user.lastName}` : null,
    }));
  }
}
