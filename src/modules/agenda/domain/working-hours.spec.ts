import { validateDuration } from './professional-settings';
import {
  DEFAULT_WORKING_HOURS,
  defaultWorkingHours,
  parseWorkingHours,
  validateWorkingHours,
} from './working-hours';

describe('horario de atención', () => {
  it('por defecto es de lunes a viernes de 10:00 a 18:00', () => {
    const hours = defaultWorkingHours();

    for (const weekday of [1, 2, 3, 4, 5] as const) {
      expect(hours[weekday]).toEqual({ start: '10:00', end: '18:00' });
    }
    expect(hours[6]).toBeNull();
    expect(hours[7]).toBeNull();
    expect(validateWorkingHours(hours)).toBeNull();
  });

  it('rechaza horarios inválidos', () => {
    const invalid = (day: { start: string; end: string }) => {
      const hours = defaultWorkingHours();
      hours[1] = day;
      return validateWorkingHours(hours);
    };

    expect(invalid({ start: '18:00', end: '10:00' })).not.toBeNull();
    expect(invalid({ start: '10:00', end: '10:30' })).not.toBeNull(); // menos de 45 min
    expect(invalid({ start: '06:00', end: '12:00' })).not.toBeNull();
    expect(invalid({ start: '10:00', end: '22:00' })).not.toBeNull();
    expect(invalid({ start: '10:03', end: '18:00' })).not.toBeNull();
    expect(invalid({ start: '10h', end: '18:00' })).not.toBeNull();
  });

  it('lee el horario guardado y vuelve al por defecto si el dato está dañado', () => {
    expect(
      parseWorkingHours({ 1: { start: '09:00', end: '13:00' }, 2: null })[1],
    ).toEqual({ start: '09:00', end: '13:00' });
    expect(parseWorkingHours('basura')).toEqual(DEFAULT_WORKING_HOURS);
    expect(parseWorkingHours({ 1: { start: '18:00', end: '10:00' } })).toEqual(
      DEFAULT_WORKING_HOURS,
    );
  });
});

describe('duración de las citas', () => {
  it('el mínimo es de 45 minutos y va en tramos de 5', () => {
    expect(validateDuration(45)).toBeNull();
    expect(validateDuration(50)).toBeNull();
    expect(validateDuration(60)).toBeNull();
    expect(validateDuration(240)).toBeNull();

    expect(validateDuration(44)).not.toBeNull();
    expect(validateDuration(30)).not.toBeNull();
    expect(validateDuration(47)).not.toBeNull();
    expect(validateDuration(241)).not.toBeNull();
    expect(validateDuration(45.5)).not.toBeNull();
  });
});
