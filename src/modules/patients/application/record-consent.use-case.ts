import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { AuditTrail } from '../../audit/application/audit-trail.service';
import type { ConsentType } from '../domain/consent';
import { CONSENT_TEMPLATES } from '../domain/consent-templates';
import {
  ConsentRepository,
  PatientRepository,
} from '../domain/patient.repository';

/** Registra que el paciente aceptó la versión VIGENTE de un consentimiento. */
@Injectable()
export class RecordConsentUseCase {
  constructor(
    private readonly patients: PatientRepository,
    private readonly consents: ConsentRepository,
    private readonly audit: AuditTrail,
  ) {}

  async execute(
    actor: AuthenticatedUser,
    patientId: string,
    type: ConsentType,
  ): Promise<void> {
    const patient = await this.patients.findById(
      actor.organizationId,
      patientId,
    );
    if (!patient) throw new NotFoundException('Paciente no encontrado');
    if (patient.status === 'ARCHIVED') {
      throw new ConflictException('El paciente está archivado');
    }

    await this.consents.record(actor.organizationId, patientId, actor.id, [
      {
        type,
        version: CONSENT_TEMPLATES[type].version,
        acceptedAt: new Date(),
      },
    ]);

    await this.audit.record(actor, {
      action: 'CONSENT',
      entity: 'Patient',
      entityId: patientId,
      metadata: { types: [type] },
    });
  }
}
