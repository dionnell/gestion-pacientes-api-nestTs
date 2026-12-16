import type { AuditEvent, NewAuditEntry } from './audit-entry';

export abstract class AuditLogRepository {
  abstract record(organizationId: string, entry: NewAuditEntry): Promise<void>;
  abstract listForEntity(
    organizationId: string,
    entity: string,
    entityId: string,
  ): Promise<AuditEvent[]>;
}
