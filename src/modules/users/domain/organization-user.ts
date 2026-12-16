import type {
  ProfessionType,
  UserRole,
} from '../../../common/domain/user-role';

export interface OrganizationUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  profession: ProfessionType | null;
  isActive: boolean;
  createdAt: Date;
}
