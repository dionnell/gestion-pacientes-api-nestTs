import type { NewConsent, PatientConsent } from './consent';
import type {
  NewPatient,
  Page,
  Patient,
  PatientChanges,
  PatientSearch,
  PatientStatus,
} from './patient';

/** Todas las operaciones reciben la organización: nunca se consulta sin acotar. */
export abstract class PatientRepository {
  abstract search(
    organizationId: string,
    query: PatientSearch,
  ): Promise<Page<Patient>>;
  abstract findById(
    organizationId: string,
    id: string,
  ): Promise<Patient | null>;
  abstract create(organizationId: string, data: NewPatient): Promise<Patient>;
  /** Devuelve null si el paciente no existe en esa organización. */
  abstract update(
    organizationId: string,
    id: string,
    changes: PatientChanges,
  ): Promise<Patient | null>;
  abstract setStatus(
    organizationId: string,
    id: string,
    status: PatientStatus,
  ): Promise<Patient | null>;
}

export abstract class ConsentRepository {
  abstract listByPatient(
    organizationId: string,
    patientId: string,
  ): Promise<PatientConsent[]>;
  abstract record(
    organizationId: string,
    patientId: string,
    recordedById: string,
    consents: NewConsent[],
  ): Promise<void>;
}
