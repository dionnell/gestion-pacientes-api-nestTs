import type { ProfessionType } from '../../../common/domain/user-role';
import type { Account } from './account';

export interface NewOrganizationAdmin {
  organizationName: string;
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  profession: ProfessionType | null;
}

/**
 * Puerto de cuentas. Estas consultas son globales (no acotadas a una
 * organización) porque ocurren antes de saber a qué organización pertenece
 * quien intenta entrar.
 */
export abstract class AccountRepository {
  abstract findByEmail(email: string): Promise<Account | null>;
  abstract findById(id: string): Promise<Account | null>;
  abstract updatePasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<void>;
  /** Crea la organización y su primer administrador en una sola operación. */
  abstract createOrganizationWithAdmin(
    input: NewOrganizationAdmin,
  ): Promise<Account>;
}
