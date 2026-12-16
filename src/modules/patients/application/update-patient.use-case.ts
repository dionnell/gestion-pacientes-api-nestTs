import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { AuditTrail } from '../../audit/application/audit-trail.service';
import type { Patient, PatientChanges } from '../domain/patient';
import { PatientRepository } from '../domain/patient.repository';
import {
  assertValidBirthDate,
  normalizeOptionalEmail,
  normalizeOptionalText,
} from './patient-input';

/** undefined = no modificar; null = borrar el dato (solo campos opcionales). */
export interface UpdatePatientInput {
  firstName?: string;
  lastName?: string;
  email?: string | null;
  phone?: string | null;
  birthDate?: string | null;
  reasonForVisit?: string | null;
}

function definedOnly(changes: PatientChanges): PatientChanges {
  return Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined),
  );
}

@Injectable()
export class UpdatePatientUseCase {
  constructor(
    private readonly patients: PatientRepository,
    private readonly audit: AuditTrail,
  ) {}

  async execute(
    actor: AuthenticatedUser,
    id: string,
    input: UpdatePatientInput,
  ): Promise<Patient> {
    const current = await this.patients.findById(actor.organizationId, id);
    if (!current) throw new NotFoundException('Paciente no encontrado');
    if (current.status === 'ARCHIVED') {
      throw new ConflictException('Restaura al paciente para poder editarlo');
    }

    assertValidBirthDate(input.birthDate);

    const requested = definedOnly({
      firstName: input.firstName?.trim(),
      lastName: input.lastName?.trim(),
      email: normalizeOptionalEmail(input.email),
      phone: normalizeOptionalText(input.phone),
      birthDate: input.birthDate,
      reasonForVisit: normalizeOptionalText(input.reasonForVisit),
    });

    // Solo se guardan (y se auditan) los campos que realmente cambiaron.
    const changedFields = (
      Object.keys(requested) as (keyof PatientChanges)[]
    ).filter((field) => requested[field] !== current[field]);
    if (changedFields.length === 0) return current;

    const changes = Object.fromEntries(
      changedFields.map((field) => [field, requested[field]]),
    ) as PatientChanges;

    const updated = await this.patients.update(
      actor.organizationId,
      id,
      changes,
    );
    if (!updated) throw new NotFoundException('Paciente no encontrado');

    await this.audit.record(actor, {
      action: 'UPDATE',
      entity: 'Patient',
      entityId: id,
      metadata: { fields: changedFields },
    });
    return updated;
  }
}
