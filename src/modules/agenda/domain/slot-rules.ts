import { toLocal } from '../../../common/time/clinic-time';
import { isWithinWorkingHours, type WorkingHours } from './working-hours';

export interface TimeRange {
  startsAt: Date;
  endsAt: Date;
}

export type SlotViolation =
  'INVALID_TIME' | 'PAST' | 'OUTSIDE_HOURS' | 'BLOCKED' | 'OVERLAP';

export const VIOLATION_MESSAGES: Record<SlotViolation, string> = {
  INVALID_TIME: 'Esa hora no existe ese día (cambio de horario)',
  PAST: 'La fecha y hora ya pasaron: la cita debe ser posterior al momento actual',
  OUTSIDE_HOURS: 'Está fuera del horario de atención del profesional',
  BLOCKED: 'El horario está bloqueado',
  OVERLAP: 'El profesional ya tiene una cita en ese horario',
};

export interface SlotContext {
  now: Date;
  workingHours: WorkingHours;
  /** Citas activas del profesional (sin la que se está moviendo). */
  busy: TimeRange[];
  /** Bloqueos que aplican al profesional (propios y de toda la consulta). */
  blocks: TimeRange[];
}

/** Intervalos [inicio, fin): terminar a las 10:45 no choca con empezar a las 10:45. */
export function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

/**
 * Reglas para agendar un horario, en este orden. Devuelve la primera que se
 * incumple, o null si el horario está disponible.
 */
export function findSlotViolation(
  slot: TimeRange,
  context: SlotContext,
): SlotViolation | null {
  // La cita debe empezar después de este mismo instante (no basta con que sea hoy).
  if (slot.startsAt <= context.now) return 'PAST';

  const start = toLocal(slot.startsAt);
  const end = toLocal(slot.endsAt);
  const endsSameDay = start.date === end.date;
  if (
    !endsSameDay ||
    !isWithinWorkingHours(
      context.workingHours,
      start.weekday,
      start.minutes,
      end.minutes,
    )
  ) {
    return 'OUTSIDE_HOURS';
  }

  if (context.blocks.some((block) => overlaps(slot, block))) return 'BLOCKED';
  if (context.busy.some((other) => overlaps(slot, other))) return 'OVERLAP';
  return null;
}
