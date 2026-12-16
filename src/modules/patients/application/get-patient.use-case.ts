import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { AuditTrail } from '../../audit/application/audit-trail.service';
import {
  computeConsentStatus,
  type ConsentStatus,
  type PatientConsent,
} from '../domain/consent';
import type { Patient } from '../domain/patient';
import {
  ConsentRepository,
  PatientRepository,
} from '../domain/patient.repository';

export interface PatientDetail {
  patient: Patient;
  consents: PatientConsent[];
  consentStatus: ConsentStatus[];
}

@Injectable()
export class GetPatientUseCase {
  constructor(
    private readonly patients: PatientRepository,
    private readonly consents: ConsentRepository,
    private readonly audit: AuditTrail,
  ) {}

  async execute(actor: AuthenticatedUser, id: string): Promise<PatientDetail> {
    const patient = await this.patients.findById(actor.organizationId, id);
    if (!patient) throw new NotFoundException('Paciente no encontrado');

    const consents = await this.consents.listByPatient(
      actor.organizationId,
      id,
    );

    // Quedó registrado quién abrió la ficha.
    await this.audit.record(actor, {
      action: 'READ',
      entity: 'Patient',
      entityId: id,
    });

    return { patient, consents, consentStatus: computeConsentStatus(consents) };
  }
}
