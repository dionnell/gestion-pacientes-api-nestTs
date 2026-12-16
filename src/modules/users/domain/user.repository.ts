import type {
  ProfessionType,
  UserRole,
} from '../../../common/domain/user-role';
import type { OrganizationUser } from './organization-user';

export interface NewUser {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  profession: ProfessionType | null;
}

/** Todas las operaciones reciben la organización: nunca se consulta sin acotar. */
export abstract class UserRepository {
  abstract listByOrganization(
    organizationId: string,
  ): Promise<OrganizationUser[]>;
  abstract create(
    organizationId: string,
    data: NewUser,
  ): Promise<OrganizationUser>;
  /** Devuelve null si el usuario no existe en esa organización. */
  abstract setActive(
    organizationId: string,
    userId: string,
    isActive: boolean,
  ): Promise<OrganizationUser | null>;
  /** El correo es único en todo el sistema, por eso esta consulta es global. */
  abstract emailExists(email: string): Promise<boolean>;
}
