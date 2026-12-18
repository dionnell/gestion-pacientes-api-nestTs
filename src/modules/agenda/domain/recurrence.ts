import { addLocalDays, weekdayOf } from '../../../common/time/clinic-time';
import { WEEKDAYS, type Weekday } from './working-hours';

export const MAX_OCCURRENCES = 60;
export const MAX_EVERY_WEEKS = 4;

export interface Recurrence {
  /** Cada cuántas semanas se repite (1 = todas las semanas). */
  everyWeeks: number;
  /** Días de la semana (1 = lunes ... 7). Vacío = el mismo día de la primera cita. */
  weekdays: Weekday[];
  /** Cantidad total de sesiones, contando la primera. */
  occurrences: number;
}

/** Devuelve un mensaje de error en español, o null si la configuración es válida. */
export function validateRecurrence(recurrence: Recurrence): string | null {
  if (
    !Number.isInteger(recurrence.everyWeeks) ||
    recurrence.everyWeeks < 1 ||
    recurrence.everyWeeks > MAX_EVERY_WEEKS
  ) {
    return `La repetición debe ser cada 1 a ${MAX_EVERY_WEEKS} semanas`;
  }
  if (
    !Number.isInteger(recurrence.occurrences) ||
    recurrence.occurrences < 2 ||
    recurrence.occurrences > MAX_OCCURRENCES
  ) {
    return `La cantidad de sesiones debe estar entre 2 y ${MAX_OCCURRENCES}`;
  }
  if (recurrence.weekdays.some((day) => !WEEKDAYS.includes(day))) {
    return 'Los días de la semana no son válidos';
  }
  return null;
}

/**
 * Fechas (YYYY-MM-DD) de todas las sesiones, la primera incluida.
 * La primera es siempre la fecha elegida; las siguientes siguen los días de la
 * semana indicados (o el mismo día de la semana si no se indica ninguno).
 * Se calculan sobre el calendario local, por eso la hora de cada sesión
 * se mantiene aunque cambie el horario de verano.
 *
 * Ej: empieza un martes, cada 1 semana, lunes y jueves, 5 sesiones:
 *   mar (la primera) -> jue -> lun -> jue -> lun
 */
export function generateOccurrenceDates(
  startDate: string,
  recurrence: Recurrence,
): string[] {
  const startWeekday = weekdayOf(startDate);
  const weekdays = [
    ...new Set<number>(
      recurrence.weekdays.length > 0 ? recurrence.weekdays : [startWeekday],
    ),
  ].sort((a, b) => a - b);

  // Lunes de la semana de la primera cita.
  const firstMonday = addLocalDays(startDate, -(startWeekday - 1));
  const dates: string[] = [startDate];

  for (
    let week = 0;
    dates.length < recurrence.occurrences &&
    week <= 104 * recurrence.everyWeeks;
    week += recurrence.everyWeeks
  ) {
    for (const weekday of weekdays) {
      const date = addLocalDays(firstMonday, week * 7 + (weekday - 1));
      if (date <= startDate) continue;
      dates.push(date);
      if (dates.length === recurrence.occurrences) break;
    }
  }
  return dates;
}
