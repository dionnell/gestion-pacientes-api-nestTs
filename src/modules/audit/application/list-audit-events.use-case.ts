import { Injectable } from '@nestjs/common';
import type { AuditEvent } from '../domain/audit-entry';
import { AuditLogRepository } from '../domain/audit-log.repository';

@Injectable()
export class ListAuditEventsUseCase {
  constructor(private readonly logs: AuditLogRepository) {}

  execute(
    organizationId: string,
    entity: string,
    entityId: string,
  ): Promise<AuditEvent[]> {
    return this.logs.listForEntity(organizationId, entity, entityId);
  }
}
