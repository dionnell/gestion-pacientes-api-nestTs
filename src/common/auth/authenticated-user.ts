import type { Request } from 'express';
import type { ProfessionType, UserRole } from '../domain/user-role';

/** Usuario autenticado que viaja en cada request (sale del access token). */
export interface AuthenticatedUser {
  id: string;
  organizationId: string;
  role: UserRole;
  profession: ProfessionType | null;
}

export type AuthenticatedRequest = Request & { user?: AuthenticatedUser };
