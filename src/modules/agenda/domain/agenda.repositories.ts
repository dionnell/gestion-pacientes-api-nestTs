import type {
  AppointmentStatus,
  AppointmentView,
  NewAppointment,
} from './appointment';
import type { ProfessionalSettings } from './professional-settings';
import type { TimeRange } from './slot-rules';
import type { TimeBlock } from './time-block';
import type {
  ProfessionType,
  UserRole,
} from '../../../common/domain/user-role';

export interface AppointmentFilter {
  professionalId?: string;
  patientId?: string;
}

/** Todas las operaciones reciben la organización: nunca se consulta sin acotar. */
export abstract class AppointmentRepository {
  abstract listBetween(
    organizationId: string,
    range: TimeRange,
    filter: AppointmentFilter,
  ): Promise<AppointmentView[]>;
  abstract findById(
    organizationId: string,
    id: string,
  ): Promise<AppointmentView | null>;
  /** Rangos ocupados por citas activas (agendadas o confirmadas) del profesional. */
  abstract listBusyRanges(
    organizationId: string,
    professionalId: string,
    range: TimeRange,
    excludeId?: string,
  ): Promise<TimeRange[]>;
  /** Crea todas las citas o ninguna. Lanza SlotTakenError si el horario ya no está libre. */
  abstract createMany(
    organizationId: string,
    items: NewAppointment[],
  ): Promise<AppointmentView[]>;
  abstract update(
    organizationId: string,
    id: string,
    changes: Partial<TimeRange> & { status?: AppointmentStatus },
  ): Promise<AppointmentView | null>;
  /** Cancela esta cita y las siguientes de la serie que sigan activas. Devuelve cuántas. */
  abstract cancelFollowing(
    organizationId: string,
    recurrenceId: string,
    from: Date,
  ): Promise<number>;
  abstract countActiveOverlapping(
    organizationId: string,
    range: TimeRange,
    professionalId: string | null,
  ): Promise<number>;
}

export abstract class TimeBlockRepository {
  /** Bloqueos del rango. Con profesional: los suyos y los de toda la consulta. */
  abstract listBetween(
    organizationId: string,
    range: TimeRange,
    professionalId?: string,
  ): Promise<TimeBlock[]>;
  abstract create(
    organizationId: string,
    data: {
      professionalId: string | null;
      startsAt: Date;
      endsAt: Date;
      reason: string;
    },
  ): Promise<TimeBlock>;
  abstract findById(
    organizationId: string,
    id: string,
  ): Promise<TimeBlock | null>;
  abstract delete(organizationId: string, id: string): Promise<boolean>;
}

export abstract class ProfessionalSettingsRepository {
  abstract find(
    organizationId: string,
    professionalId: string,
  ): Promise<ProfessionalSettings | null>;
  abstract listByOrganization(
    organizationId: string,
  ): Promise<ProfessionalSettings[]>;
  abstract save(
    organizationId: string,
    settings: ProfessionalSettings,
  ): Promise<void>;
}

export interface Professional {
  id: string;
  firstName: string;
  lastName: string;
  profession: ProfessionType;
  role: UserRole;
}

/** Profesionales activos de la organización (usuarios con profesión). */
export abstract class ProfessionalDirectory {
  abstract list(organizationId: string): Promise<Professional[]>;
  abstract find(
    organizationId: string,
    id: string,
  ): Promise<Professional | null>;
}

export interface PatientSummary {
  id: string;
  firstName: string;
  lastName: string;
  status: 'ACTIVE' | 'ARCHIVED';
}

export abstract class PatientDirectory {
  abstract find(
    organizationId: string,
    id: string,
  ): Promise<PatientSummary | null>;
}
