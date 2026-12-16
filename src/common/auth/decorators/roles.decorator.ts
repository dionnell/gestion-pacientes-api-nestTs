import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../../domain/user-role';

export const ROLES_KEY = 'roles';

/** Restringe una ruta (o un controlador) a ciertos roles. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
