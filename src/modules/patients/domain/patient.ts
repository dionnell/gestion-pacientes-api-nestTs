export type PatientStatus = 'ACTIVE' | 'ARCHIVED';

export interface Patient {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  /** Fecha en formato YYYY-MM-DD (sin hora ni zona horaria). */
  birthDate: string | null;
  reasonForVisit: string | null;
  status: PatientStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewPatient {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  birthDate: string | null;
  reasonForVisit: string | null;
}

export type PatientChanges = Partial<NewPatient>;

export interface PatientSearch {
  search?: string;
  status: PatientStatus | 'ALL';
  page: number;
  pageSize: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
