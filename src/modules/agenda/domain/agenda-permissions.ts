import { ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';

/**
 * Administración y secretaría manejan la agenda de cualquier profesional.
 * Un profesional solo maneja la suya.
 */
export function assertCanManageAgendaOf(
  actor: AuthenticatedUser,
  professionalId: string,
): void {
  if (actor.role === 'PROFESSIONAL' && actor.id !== professionalId) {
    throw new ForbiddenException('Solo puedes gestionar tu propia agenda');
  }
}
