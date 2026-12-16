import { BadRequestException } from '@nestjs/common';

/** Texto vacío o con solo espacios se guarda como "sin dato". undefined = no tocar. */
export function normalizeOptionalText(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

export function normalizeOptionalEmail(
  value: string | null | undefined,
): string | null | undefined {
  const normalized = normalizeOptionalText(value);
  return typeof normalized === 'string' ? normalized.toLowerCase() : normalized;
}

const BIRTH_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Valida que sea una fecha real (YYYY-MM-DD), no futura y no anterior a 1900. */
export function assertValidBirthDate(
  value: string | null | undefined,
  now: Date = new Date(),
): void {
  if (value === null || value === undefined) return;

  const match = BIRTH_DATE_PATTERN.exec(value);
  const date = match
    ? new Date(
        Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
      )
    : null;
  const isRealDate = date !== null && date.toISOString().slice(0, 10) === value;

  if (!isRealDate) {
    throw new BadRequestException('La fecha de nacimiento no es válida');
  }
  if (date.getTime() > now.getTime() || date.getUTCFullYear() < 1900) {
    throw new BadRequestException(
      'La fecha de nacimiento está fuera del rango permitido',
    );
  }
}
