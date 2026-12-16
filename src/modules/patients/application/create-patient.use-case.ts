import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { AuditTrail } from '../../audit/application/audit-trail.service';
import type { ConsentType } from '../domain/consent';
import { CONSENT_TEMPLATES } from '../domain/consent-templates';
import type { Patient } from '../domain/patient';
import {
  ConsentRepository,
  PatientRepository,
} from '../domain/patient.repository';
import {
  assertValidBirthDate,
  normalizeOptionalEmail,
  normalizeOptionalText,
} from './patient-input';

export interface CreatePatientInput {
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  birthDate?: string | null;
  reasonForVisit?: string | null;
  /** Consentimientos que el paciente aceptó al momento de registrarlo. */
  consents?: ConsentType[];
}

@Injectable()
export class CreatePatientUseCase {
  constructor(
    private readonly patients: PatientRepository,
    private readonly consents: ConsentRepository,
    private readonly audit: AuditTrail,
  ) {}

  async execute(
    actor: AuthenticatedUser,
    input: CreatePatientInput,
  ): Promise<Patient> {
    assertValidBirthDate(input.birthDate);

    const patient = await this.patients.create(actor.organizationId, {
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: normalizeOptionalEmail(input.email) ?? null,
      phone: normalizeOptionalText(input.phone) ?? null,
      birthDate: input.birthDate ?? null,
      reasonForVisit: normalizeOptionalText(input.reasonForVisit) ?? null,
    });

    await this.audit.record(actor, {
      action: 'CREATE',
      entity: 'Patient',
      entityId: patient.id,
    });

    const accepted = [...new Set(input.consents ?? [])];
    if (accepted.length > 0) {
      const acceptedAt = new Date();
      await this.consents.record(
        actor.organizationId,
        patient.id,
        actor.id,
        accepted.map((type) => ({
          type,
          version: CONSENT_TEMPLATES[type].version,
          acceptedAt,
        })),
      );
      await this.audit.record(actor, {
        action: 'CONSENT',
        entity: 'Patient',
        entityId: patient.id,
        metadata: { types: accepted },
      });
    }

    return patient;
  }
}
