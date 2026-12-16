import { randomUUID } from 'node:crypto';
import type {
  ProfessionType,
  UserRole,
} from '../../src/common/domain/user-role';
import type { Account } from '../../src/modules/auth/domain/account';
import {
  AccountRepository,
  NewOrganizationAdmin,
} from '../../src/modules/auth/domain/account.repository';
import {
  RefreshTokenRepository,
  StoredRefreshToken,
} from '../../src/modules/auth/domain/refresh-token.repository';
import type { OrganizationUser } from '../../src/modules/users/domain/organization-user';
import {
  NewUser,
  UserRepository,
} from '../../src/modules/users/domain/user.repository';

interface UserRecord {
  id: string;
  organizationId: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  profession: ProfessionType | null;
  isActive: boolean;
  createdAt: Date;
}

/** "Base de datos" en memoria compartida por los repositorios falsos de los tests. */
export class InMemoryStore {
  organizations = new Map<string, string>(); // id -> nombre
  users: UserRecord[] = [];
  refreshTokens: (StoredRefreshToken & { tokenHash: string })[] = [];
}

export class InMemoryAccountRepository extends AccountRepository {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  findByEmail(email: string): Promise<Account | null> {
    const user = this.store.users.find((u) => u.email === email);
    return Promise.resolve(user ? this.toAccount(user) : null);
  }

  findById(id: string): Promise<Account | null> {
    const user = this.store.users.find((u) => u.id === id);
    return Promise.resolve(user ? this.toAccount(user) : null);
  }

  createOrganizationWithAdmin(input: NewOrganizationAdmin): Promise<Account> {
    const organizationId = randomUUID();
    this.store.organizations.set(organizationId, input.organizationName);
    const user: UserRecord = {
      id: randomUUID(),
      organizationId,
      email: input.email,
      passwordHash: input.passwordHash,
      firstName: input.firstName,
      lastName: input.lastName,
      role: 'ADMIN',
      profession: input.profession,
      isActive: true,
      createdAt: new Date(),
    };
    this.store.users.push(user);
    return Promise.resolve(this.toAccount(user));
  }

  private toAccount(user: UserRecord): Account {
    return {
      ...user,
      organizationName: this.store.organizations.get(user.organizationId) ?? '',
    };
  }
}

export class InMemoryRefreshTokenRepository extends RefreshTokenRepository {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  create(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    this.store.refreshTokens.push({
      id: randomUUID(),
      revokedAt: null,
      ...input,
    });
    return Promise.resolve();
  }

  findByHash(tokenHash: string): Promise<StoredRefreshToken | null> {
    const token = this.store.refreshTokens.find(
      (t) => t.tokenHash === tokenHash,
    );
    return Promise.resolve(token ?? null);
  }

  revoke(id: string): Promise<void> {
    const token = this.store.refreshTokens.find((t) => t.id === id);
    if (token) token.revokedAt = new Date();
    return Promise.resolve();
  }

  revokeAllForUser(userId: string): Promise<void> {
    for (const token of this.store.refreshTokens) {
      if (token.userId === userId && !token.revokedAt) {
        token.revokedAt = new Date();
      }
    }
    return Promise.resolve();
  }
}

export class InMemoryUserRepository extends UserRepository {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  listByOrganization(organizationId: string): Promise<OrganizationUser[]> {
    return Promise.resolve(
      this.store.users.filter((u) => u.organizationId === organizationId),
    );
  }

  create(organizationId: string, data: NewUser): Promise<OrganizationUser> {
    const user: UserRecord = {
      id: randomUUID(),
      organizationId,
      isActive: true,
      createdAt: new Date(),
      ...data,
    };
    this.store.users.push(user);
    return Promise.resolve(user);
  }

  setActive(
    organizationId: string,
    userId: string,
    isActive: boolean,
  ): Promise<OrganizationUser | null> {
    const user = this.store.users.find(
      (u) => u.id === userId && u.organizationId === organizationId,
    );
    if (!user) return Promise.resolve(null);
    user.isActive = isActive;
    return Promise.resolve(user);
  }

  emailExists(email: string): Promise<boolean> {
    return Promise.resolve(this.store.users.some((u) => u.email === email));
  }
}
