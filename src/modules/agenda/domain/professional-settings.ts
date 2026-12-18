import {
  MAX_APPOINTMENT_MINUTES,
  MIN_APPOINTMENT_MINUTES,
  TIME_STEP_MINUTES,
  defaultWorkingHours,
  type WorkingHours,
} from './working-hours';

export interface ProfessionalSettings {
  professionalId: string;
  appointmentDurationMinutes: number;
  workingHours: WorkingHours;
}

export function defaultSettings(professionalId: string): ProfessionalSettings {
  return {
    professionalId,
    appointmentDurationMinutes: MIN_APPOINTMENT_MINUTES,
    workingHours: defaultWorkingHours(),
  };
}

/** Devuelve un mensaje de error en español, o null si la duración es válida. */
export function validateDuration(minutes: number): string | null {
  if (!Number.isInteger(minutes))
    return 'La duración debe ser un número entero de minutos';
  if (minutes < MIN_APPOINTMENT_MINUTES) {
    return `La duración mínima de una cita es de ${MIN_APPOINTMENT_MINUTES} minutos`;
  }
  if (minutes > MAX_APPOINTMENT_MINUTES) {
    return `La duración máxima de una cita es de ${MAX_APPOINTMENT_MINUTES} minutos`;
  }
  if (minutes % TIME_STEP_MINUTES !== 0) {
    return `La duración debe ser múltiplo de ${TIME_STEP_MINUTES} minutos`;
  }
  return null;
}
