import type { ProfessionType } from '../../../common/domain/user-role';

export const APPOINTMENT_STATUSES = [
  'SCHEDULED',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Citas que ocupan el horario del profesional. */
export const ACTIVE_STATUSES: AppointmentStatus[] = ['SCHEDULED', 'CONFIRMED'];

export interface PersonRef {
  id: string;
  firstName: string;
  lastName: string;
}

export interface AppointmentView {
  id: string;
  patient: PersonRef;
  professional: PersonRef & { profession: ProfessionType | null };
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  /** Las citas de una misma serie recurrente comparten este id. */
  recurrenceId: string | null;
}

const TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  SCHEDULED: ['CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'],
  CONFIRMED: ['CANCELLED', 'COMPLETED', 'NO_SHOW'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export function canTransition(
  from: AppointmentStatus,
  to: AppointmentStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

/** "Realizada" y "No asistió" solo tienen sentido cuando la cita ya comenzó. */
export function requiresStarted(status: AppointmentStatus): boolean {
  return status === 'COMPLETED' || status === 'NO_SHOW';
}

export interface NewAppointment {
  id: string;
  patientId: string;
  professionalId: string;
  startsAt: Date;
  endsAt: Date;
  recurrenceId: string | null;
}

/** La base de datos rechazó la cita porque otra ocupó ese horario al mismo tiempo. */
export class SlotTakenError extends Error {
  constructor() {
    super('El horario ya fue ocupado por otra cita');
    this.name = 'SlotTakenError';
  }
}
