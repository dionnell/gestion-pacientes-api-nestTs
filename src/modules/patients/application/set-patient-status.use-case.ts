import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { AuditTrail } from '../../audit/application/audit-trail.service';
import type { Patient, PatientStatus } from '../domain/patient';
import { PatientRepository } from '../domain/patient.repository';

/** Archiva o restaura a un paciente. Los pacientes nunca se borran. */
@Injectable()
export class SetPatientStatusUseCase {
  constructor(
    private readonly patients: PatientRepository,
    private readonly audit: AuditTrail,
  ) {}

  async execute(
    actor: AuthenticatedUser,
    id: string,
    status: PatientStatus,
  ): Promise<Patient> {
    const current = await this.patients.findById(actor.organizationId, id);
    if (!current) throw new NotFoundException('Paciente no encontrado');
    if (current.status === status) return current;

    const updated = await this.patients.setStatus(
      actor.organizationId,
      id,
      status,
    );
    if (!updated) throw new NotFoundException('Paciente no encontrado');

    await this.audit.record(actor, {
      action: status === 'ARCHIVED' ? 'ARCHIVE' : 'RESTORE',
      entity: 'Patient',
      entityId: id,
    });
    return updated;
  }
}
