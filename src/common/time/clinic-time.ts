import { DateTime } from 'luxon';

/**
 * Zona horaria de la consulta. Las fechas se guardan en UTC y se interpretan y
 * muestran siempre en esta zona (Chile continental, con horario de verano).
 * Si algún día se atienden otras zonas, esto pasa a ser un dato de la organización.
 */
export const CLINIC_TIME_ZONE = 'America/Santiago';

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const DAY_IN_MINUTES = 24 * 60;

export interface LocalMoment {
  /** YYYY-MM-DD en hora de la consulta */
  date: string;
  /** Minutos desde la medianoche local */
  minutes: number;
  /** 1 = lunes ... 7 = domingo */
  weekday: number;
}

export function isValidLocalDate(date: string): boolean {
  return (
    DATE_PATTERN.test(date) && DateTime.fromISO(date, { zone: 'utc' }).isValid
  );
}

export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(minutes: number): string {
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Convierte fecha y hora locales a un instante UTC.
 * Devuelve null si esa hora no existe (por ejemplo, el salto del cambio de hora).
 */
export function localToUtc(date: string, time: string): Date | null {
  const moment = DateTime.fromISO(`${date}T${time}`, {
    zone: CLINIC_TIME_ZONE,
  });
  if (
    !moment.isValid ||
    moment.toFormat('yyyy-LL-dd') !== date ||
    moment.toFormat('HH:mm') !== time
  ) {
    return null;
  }
  return moment.toJSDate();
}

export function toLocal(instant: Date): LocalMoment {
  const moment = DateTime.fromJSDate(instant, { zone: CLINIC_TIME_ZONE });
  return {
    date: moment.toFormat('yyyy-LL-dd'),
    minutes: moment.hour * 60 + moment.minute,
    weekday: moment.weekday,
  };
}

/** Suma días a una fecha (YYYY-MM-DD). Es aritmética de calendario: no depende de la zona. */
export function addLocalDays(date: string, days: number): string {
  return DateTime.fromISO(date, { zone: 'utc' })
    .plus({ days })
    .toFormat('yyyy-LL-dd');
}

export function weekdayOf(date: string): number {
  return DateTime.fromISO(date, { zone: 'utc' }).weekday;
}

/** Cantidad de días entre dos fechas (to - from). */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    DateTime.fromISO(to, { zone: 'utc' }).diff(
      DateTime.fromISO(from, { zone: 'utc' }),
      'days',
    ).days,
  );
}

/** Medianoche local de esa fecha, como instante UTC. */
export function startOfLocalDay(date: string): Date {
  return DateTime.fromISO(date, { zone: CLINIC_TIME_ZONE })
    .startOf('day')
    .toJSDate();
}

export function todayLocal(now: Date = new Date()): string {
  return toLocal(now).date;
}

/** Rango [desde 00:00, hasta+1 00:00) en hora local, como instantes UTC. */
export function localDateRangeToUtc(
  from: string,
  to: string,
): { startsAt: Date; endsAt: Date } {
  return {
    startsAt: startOfLocalDay(from),
    endsAt: startOfLocalDay(addLocalDays(to, 1)),
  };
}

export { DAY_IN_MINUTES };
