import {
  addLocalDays,
  daysBetween,
  isValidLocalDate,
  localDateRangeToUtc,
  localToUtc,
  minutesToTime,
  timeToMinutes,
  toLocal,
  weekdayOf,
} from './clinic-time';

describe('clinic-time (zona America/Santiago)', () => {
  it('convierte hora local de verano e invierno a UTC', () => {
    // Diciembre: horario de verano (UTC-3). Julio: horario de invierno (UTC-4).
    expect(localToUtc('2026-12-17', '10:00')?.toISOString()).toBe(
      '2026-12-17T13:00:00.000Z',
    );
    expect(localToUtc('2026-07-15', '10:00')?.toISOString()).toBe(
      '2026-07-15T14:00:00.000Z',
    );
  });

  it('vuelve a la hora local original (ida y vuelta)', () => {
    const utc = localToUtc('2026-12-17', '17:45');
    expect(utc && toLocal(utc)).toEqual({
      date: '2026-12-17',
      minutes: 17 * 60 + 45,
      weekday: 4,
    });
  });

  it('la misma hora local cambia de instante UTC cuando cambia el horario', () => {
    const beforeChange = localToUtc('2026-09-01', '10:00');
    const afterChange = localToUtc('2026-09-08', '10:00');

    expect(beforeChange?.toISOString()).toBe('2026-09-01T14:00:00.000Z');
    expect(afterChange?.toISOString()).toBe('2026-09-08T13:00:00.000Z');
  });

  it('devuelve null si la hora no existe ese día (salto del cambio de hora)', () => {
    // 6 de septiembre de 2026: a las 00:00 los relojes pasan a las 01:00.
    expect(localToUtc('2026-09-06', '00:30')).toBeNull();
    expect(localToUtc('2026-09-06', '01:00')).not.toBeNull();
  });

  it('rechaza fechas y horas inválidas', () => {
    expect(localToUtc('2026-02-30', '10:00')).toBeNull();
    expect(isValidLocalDate('2026-02-30')).toBe(false);
    expect(isValidLocalDate('2026-12-17')).toBe(true);
  });

  it('hace aritmética de fechas sin depender de la zona', () => {
    expect(addLocalDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-12-01', '2026-12-17')).toBe(16);
    expect(weekdayOf('2026-12-17')).toBe(4); // jueves
  });

  it('el rango de fechas locales cubre días completos aunque cambie el horario', () => {
    const range = localDateRangeToUtc('2026-09-05', '2026-09-06');

    // 5 sep 00:00 (UTC-4) hasta 7 sep 00:00 (UTC-3): 47 horas por el cambio de hora.
    expect(range.startsAt.toISOString()).toBe('2026-09-05T04:00:00.000Z');
    expect(range.endsAt.toISOString()).toBe('2026-09-07T03:00:00.000Z');
  });

  it('convierte horas y minutos', () => {
    expect(timeToMinutes('10:45')).toBe(645);
    expect(minutesToTime(645)).toBe('10:45');
  });
});
