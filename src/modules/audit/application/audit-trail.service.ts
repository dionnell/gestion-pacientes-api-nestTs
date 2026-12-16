import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import type { AuditAction, AuditMetadata } from '../domain/audit-entry';
import { AuditLogRepository } from '../domain/audit-log.repository';

export interface AuditRecord {
  action: AuditAction;
  entity: string;
  entityId: string;
  metadata?: AuditMetadata;
}

/** Registro de auditoría: quién hizo qué sobre qué y cuándo. */
@Injectable()
export class AuditTrail {
  constructor(private readonly logs: AuditLogRepository) {}

  record(actor: AuthenticatedUser, entry: AuditRecord): Promise<void> {
    return this.logs.record(actor.organizationId, {
      userId: actor.id,
      ...entry,
    });
  }
}
