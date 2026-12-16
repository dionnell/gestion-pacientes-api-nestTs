import type {
  ProfessionType,
  UserRole,
} from '../../../common/domain/user-role';
import type { Account } from './account';

export interface SessionUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  profession: ProfessionType | null;
  organization: { id: string; name: string };
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  user: SessionUser;
}

export function toSessionUser(account: Account): SessionUser {
  return {
    id: account.id,
    firstName: account.firstName,
    lastName: account.lastName,
    email: account.email,
    role: account.role,
    profession: account.profession,
    organization: {
      id: account.organizationId,
      name: account.organizationName,
    },
  };
}
