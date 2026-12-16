import { BadRequestException } from '@nestjs/common';
import {
  assertValidBirthDate,
  normalizeOptionalEmail,
  normalizeOptionalText,
} from './patient-input';

describe('normalizeOptionalText', () => {
  it('convierte texto vacío en null y respeta undefined', () => {
    expect(normalizeOptionalText('   ')).toBeNull();
    expect(normalizeOptionalText(null)).toBeNull();
    expect(normalizeOptionalText(undefined)).toBeUndefined();
    expect(normalizeOptionalText('  hola ')).toBe('hola');
  });

  it('pone el correo en minúsculas', () => {
    expect(normalizeOptionalEmail(' ANA@Correo.CL ')).toBe('ana@correo.cl');
  });
});

describe('assertValidBirthDate', () => {
  const now = new Date('2026-12-16T12:00:00Z');

  it('acepta fechas válidas y vacías', () => {
    expect(() => assertValidBirthDate('1990-05-21', now)).not.toThrow();
    expect(() => assertValidBirthDate(null, now)).not.toThrow();
    expect(() => assertValidBirthDate(undefined, now)).not.toThrow();
  });

  it('rechaza fechas inexistentes, futuras o muy antiguas', () => {
    expect(() => assertValidBirthDate('2020-02-31', now)).toThrow(
      BadRequestException,
    );
    expect(() => assertValidBirthDate('2027-01-01', now)).toThrow(
      BadRequestException,
    );
    expect(() => assertValidBirthDate('1850-01-01', now)).toThrow(
      BadRequestException,
    );
    expect(() => assertValidBirthDate('hoy', now)).toThrow(BadRequestException);
  });
});
