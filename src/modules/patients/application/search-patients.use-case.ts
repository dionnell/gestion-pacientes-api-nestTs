import { Injectable } from '@nestjs/common';
import type { Page, Patient, PatientSearch } from '../domain/patient';
import { PatientRepository } from '../domain/patient.repository';

@Injectable()
export class SearchPatientsUseCase {
  constructor(private readonly patients: PatientRepository) {}

  execute(
    organizationId: string,
    query: PatientSearch,
  ): Promise<Page<Patient>> {
    return this.patients.search(organizationId, {
      ...query,
      search: query.search?.trim() || undefined,
    });
  }
}
