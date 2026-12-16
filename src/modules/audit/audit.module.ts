import { Module } from '@nestjs/common';
import { AuditTrail } from './application/audit-trail.service';
import { ListAuditEventsUseCase } from './application/list-audit-events.use-case';
import { AuditLogRepository } from './domain/audit-log.repository';
import { PrismaAuditLogRepository } from './infrastructure/prisma-audit-log.repository';

@Module({
  providers: [
    AuditTrail,
    ListAuditEventsUseCase,
    { provide: AuditLogRepository, useClass: PrismaAuditLogRepository },
  ],
  exports: [AuditTrail, ListAuditEventsUseCase],
})
export class AuditModule {}
