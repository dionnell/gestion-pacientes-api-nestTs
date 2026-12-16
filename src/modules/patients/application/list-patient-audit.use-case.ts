import { Injectable, NotFoundException } from '@nestjs/common';
import { ListAuditEventsUseCase } from '../../audit/application/list-audit-events.use-case';
import type { AuditEvent } from '../../audit/domain/audit-entry';
import { PatientRepository } from '../domain/patient.repository';

@Injectable()
export class ListPatientAuditUseCase {
  constructor(
    private readonly patients: PatientRepository,
    private readonly auditEvents: ListAuditEventsUseCase,
  ) {}

  async execute(
    organizationId: string,
    patientId: string,
  ): Promise<AuditEvent[]> {
    const patient = await this.patients.findById(organizationId, patientId);
    if (!patient) throw new NotFoundException('Paciente no encontrado');

    return this.auditEvents.execute(organizationId, 'Patient', patientId);
  }
}
