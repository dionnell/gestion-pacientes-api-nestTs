import { TIME_PATTERN, timeToMinutes } from '../../../common/time/clinic-time';

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const; // 1 = lunes ... 7 = domingo
export type Weekday = (typeof WEEKDAYS)[number];

export type DayHours = { start: string; end: string };
export type WorkingHours = Record<Weekday, DayHours | null>;

/** Duración de las citas: mínimo 45 minutos, en tramos de 5. */
export const MIN_APPOINTMENT_MINUTES = 45;
export const MAX_APPOINTMENT_MINUTES = 240;
export const TIME_STEP_MINUTES = 5;

/** Límites de la grilla del calendario. */
export const EARLIEST_MINUTE = 7 * 60;
export const LATEST_MINUTE = 21 * 60;

/** Horario por defecto: lunes a viernes de 10:00 a 18:00. */
export const DEFAULT_WORKING_HOURS: WorkingHours = {
  1: { start: '10:00', end: '18:00' },
  2: { start: '10:00', end: '18:00' },
  3: { start: '10:00', end: '18:00' },
  4: { start: '10:00', end: '18:00' },
  5: { start: '10:00', end: '18:00' },
  6: null,
  7: null,
};

export function defaultWorkingHours(): WorkingHours {
  return structuredClone(DEFAULT_WORKING_HOURS);
}

function isValidTime(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    TIME_PATTERN.test(value) &&
    timeToMinutes(value) % TIME_STEP_MINUTES === 0
  );
}

/** Devuelve un mensaje de error en español, o null si el horario es válido. */
export function validateWorkingHours(hours: WorkingHours): string | null {
  for (const weekday of WEEKDAYS) {
    const day = hours[weekday];
    if (day === null) continue;

    if (!day || !isValidTime(day.start) || !isValidTime(day.end)) {
      return 'Las horas deben tener el formato HH:mm y ser múltiplos de 5 minutos';
    }
    const start = timeToMinutes(day.start);
    const end = timeToMinutes(day.end);
    if (start < EARLIEST_MINUTE || end > LATEST_MINUTE) {
      return 'El horario de atención debe estar entre las 07:00 y las 21:00';
    }
    if (end - start < MIN_APPOINTMENT_MINUTES) {
      return `Cada día de atención debe durar al menos ${MIN_APPOINTMENT_MINUTES} minutos`;
    }
  }
  return null;
}

/** Lee el horario guardado; si el dato está dañado vuelve al horario por defecto. */
export function parseWorkingHours(value: unknown): WorkingHours {
  if (typeof value !== 'object' || value === null) return defaultWorkingHours();

  const raw = value as Record<string, unknown>;
  const hours = {} as WorkingHours;
  for (const weekday of WEEKDAYS) {
    const day = raw[String(weekday)];
    if (day === null || day === undefined) {
      hours[weekday] = null;
    } else {
      const { start, end } = day as { start?: unknown; end?: unknown };
      hours[weekday] =
        typeof start === 'string' && typeof end === 'string'
          ? { start, end }
          : null;
    }
  }
  return validateWorkingHours(hours) === null ? hours : defaultWorkingHours();
}

export function isWithinWorkingHours(
  hours: WorkingHours,
  weekday: number,
  startMinute: number,
  endMinute: number,
): boolean {
  const day = hours[weekday as Weekday];
  if (!day) return false;
  return (
    startMinute >= timeToMinutes(day.start) &&
    endMinute <= timeToMinutes(day.end)
  );
}
