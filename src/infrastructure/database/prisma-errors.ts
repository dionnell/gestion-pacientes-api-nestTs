/** Código de Prisma para "violación de restricción única". */
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}

/** La restricción "appointments_no_overlap" de PostgreSQL (código 23P01) rechazó la cita. */
export function isExclusionViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;

  const { message, code } = error as { message?: unknown; code?: unknown };
  return (
    code === '23P01' ||
    (typeof message === 'string' &&
      (message.includes('23P01') ||
        message.includes('appointments_no_overlap')))
  );
}
