import { localToUtc, toLocal } from '../../../common/time/clinic-time';
import {
  generateOccurrenceDates,
  validateRecurrence,
  type Recurrence,
} from './recurrence';

const weekly = (
  occurrences: number,
  extra: Partial<Recurrence> = {},
): Recurrence => ({
  everyWeeks: 1,
  weekdays: [],
  occurrences,
  ...extra,
});

describe('generateOccurrenceDates', () => {
  it('repite todas las semanas el mismo día (martes, 8 sesiones)', () => {
    const dates = generateOccurrenceDates('2026-12-15', weekly(8));

    expect(dates).toHaveLength(8);
    expect(dates[0]).toBe('2026-12-15');
    expect(dates[1]).toBe('2026-12-22');
    expect(dates[7]).toBe('2027-02-02');
  });

  it('repite cada 2 semanas', () => {
    const dates = generateOccurrenceDates(
      '2026-12-15',
      weekly(4, { everyWeeks: 2 }),
    );

    expect(dates).toEqual([
      '2026-12-15',
      '2026-12-29',
      '2027-01-12',
      '2027-01-26',
    ]);
  });

  it('permite varios días por semana, empezando en cualquier día', () => {
    // Empieza un martes; luego jueves y lunes.
    const dates = generateOccurrenceDates(
      '2026-12-15',
      weekly(5, { weekdays: [1, 4] }),
    );

    expect(dates).toEqual([
      '2026-12-15',
      '2026-12-17',
      '2026-12-21',
      '2026-12-24',
      '2026-12-28',
    ]);
  });

  it('si empieza en uno de los días elegidos, no lo repite', () => {
    const dates = generateOccurrenceDates(
      '2026-12-14',
      weekly(4, { weekdays: [1, 3, 5] }),
    );

    expect(dates).toEqual([
      '2026-12-14',
      '2026-12-16',
      '2026-12-18',
      '2026-12-21',
    ]);
  });

  it('mantiene la hora local (10:00) al cruzar el cambio de horario', () => {
    // Del invierno (UTC-4) al verano (UTC-3): el 6 de septiembre de 2026.
    const dates = generateOccurrenceDates('2026-09-01', weekly(3));

    const localTimes = dates.map((date) => {
      const utc = localToUtc(date, '10:00');
      return utc && toLocal(utc).minutes;
    });
    expect(localTimes).toEqual([600, 600, 600]);
    expect(localToUtc('2026-09-01', '10:00')?.toISOString()).toBe(
      '2026-09-01T14:00:00.000Z',
    );
    expect(localToUtc('2026-09-15', '10:00')?.toISOString()).toBe(
      '2026-09-15T13:00:00.000Z',
    );
  });
});

describe('validateRecurrence', () => {
  it('acepta configuraciones válidas', () => {
    expect(validateRecurrence(weekly(8))).toBeNull();
    expect(
      validateRecurrence(weekly(60, { everyWeeks: 4, weekdays: [1, 3] })),
    ).toBeNull();
  });

  it('rechaza cantidades y frecuencias fuera de rango', () => {
    expect(validateRecurrence(weekly(1))).not.toBeNull();
    expect(validateRecurrence(weekly(61))).not.toBeNull();
    expect(validateRecurrence(weekly(4, { everyWeeks: 0 }))).not.toBeNull();
    expect(validateRecurrence(weekly(4, { everyWeeks: 5 }))).not.toBeNull();
  });
});
