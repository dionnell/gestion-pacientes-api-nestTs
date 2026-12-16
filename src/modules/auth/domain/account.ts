import type {
  ProfessionType,
  UserRole,
} from '../../../common/domain/user-role';

/** Usuario con lo necesario para autenticarlo. */
export interface Account {
  id: string;
  organizationId: string;
  organizationName: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  profession: ProfessionType | null;
  isActive: boolean;
}
