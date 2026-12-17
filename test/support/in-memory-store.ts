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
import {
  EmailSender,
  type EmailMessage,
} from '../../src/common/email/email-sender';
import { PasswordResetTokenRepository } from '../../src/modules/auth/domain/password-reset-token.repository';
import type {
  AuditEvent,
  NewAuditEntry,
} from '../../src/modules/audit/domain/audit-entry';
import { AuditLogRepository } from '../../src/modules/audit/domain/audit-log.repository';
import type {
  NewConsent,
  PatientConsent,
} from '../../src/modules/patients/domain/consent';
import type {
  NewPatient,
  Page,
  Patient,
  PatientChanges,
  PatientSearch,
  PatientStatus,
} from '../../src/modules/patients/domain/patient';
import {
  ConsentRepository,
  PatientRepository,
} from '../../src/modules/patients/domain/patient.repository';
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
  passwordResetTokens: {
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    usedAt: Date | null;
    createdAt: Date;
  }[] = [];
  sentEmails: EmailMessage[] = [];
  patients: (Patient & { organizationId: string })[] = [];
  consents: (PatientConsent & {
    organizationId: string;
    patientId: string;
  })[] = [];
  auditLogs: (AuditEvent & {
    organizationId: string;
    entity: string;
    entityId: string;
    userId: string | null;
  })[] = [];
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

  updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    const user = this.store.users.find((u) => u.id === userId);
    if (user) user.passwordHash = passwordHash;
    return Promise.resolve();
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

export class InMemoryPatientRepository extends PatientRepository {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  search(organizationId: string, query: PatientSearch): Promise<Page<Patient>> {
    const terms = (query.search ?? '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const matching = this.store.patients
      .filter((p) => p.organizationId === organizationId)
      .filter((p) => query.status === 'ALL' || p.status === query.status)
      .filter((p) =>
        terms.every((term) =>
          [p.firstName, p.lastName, p.email ?? '', p.phone ?? '']
            .join(' ')
            .toLowerCase()
            .includes(term),
        ),
      )
      .sort(
        (a, b) =>
          a.lastName.localeCompare(b.lastName) ||
          a.firstName.localeCompare(b.firstName),
      );

    const start = (query.page - 1) * query.pageSize;
    return Promise.resolve({
      items: matching.slice(start, start + query.pageSize),
      total: matching.length,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  findById(organizationId: string, id: string): Promise<Patient | null> {
    return Promise.resolve(this.find(organizationId, id) ?? null);
  }

  create(organizationId: string, data: NewPatient): Promise<Patient> {
    const now = new Date();
    const patient = {
      id: randomUUID(),
      organizationId,
      status: 'ACTIVE' as PatientStatus,
      createdAt: now,
      updatedAt: now,
      ...data,
    };
    this.store.patients.push(patient);
    return Promise.resolve(patient);
  }

  update(
    organizationId: string,
    id: string,
    changes: PatientChanges,
  ): Promise<Patient | null> {
    const patient = this.find(organizationId, id);
    if (!patient) return Promise.resolve(null);
    Object.assign(patient, changes, { updatedAt: new Date() });
    return Promise.resolve(patient);
  }

  setStatus(
    organizationId: string,
    id: string,
    status: PatientStatus,
  ): Promise<Patient | null> {
    const patient = this.find(organizationId, id);
    if (!patient) return Promise.resolve(null);
    patient.status = status;
    return Promise.resolve(patient);
  }

  private find(organizationId: string, id: string) {
    return this.store.patients.find(
      (p) => p.id === id && p.organizationId === organizationId,
    );
  }
}

export class InMemoryConsentRepository extends ConsentRepository {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  listByPatient(
    organizationId: string,
    patientId: string,
  ): Promise<PatientConsent[]> {
    return Promise.resolve(
      this.store.consents.filter(
        (c) => c.organizationId === organizationId && c.patientId === patientId,
      ),
    );
  }

  record(
    organizationId: string,
    patientId: string,
    recordedById: string,
    consents: NewConsent[],
  ): Promise<void> {
    const author = this.store.users.find((u) => u.id === recordedById);
    for (const consent of consents) {
      this.store.consents.push({
        id: randomUUID(),
        organizationId,
        patientId,
        recordedBy: author ? `${author.firstName} ${author.lastName}` : null,
        ...consent,
      });
    }
    return Promise.resolve();
  }
}

export class InMemoryAuditLogRepository extends AuditLogRepository {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  record(organizationId: string, entry: NewAuditEntry): Promise<void> {
    const author = this.store.users.find((u) => u.id === entry.userId);
    this.store.auditLogs.push({
      id: randomUUID(),
      organizationId,
      entity: entry.entity,
      entityId: entry.entityId,
      userId: entry.userId,
      action: entry.action,
      metadata: entry.metadata ?? null,
      createdAt: new Date(),
      userName: author ? `${author.firstName} ${author.lastName}` : null,
    });
    return Promise.resolve();
  }

  listForEntity(
    organizationId: string,
    entity: string,
    entityId: string,
  ): Promise<AuditEvent[]> {
    return Promise.resolve(
      this.store.auditLogs
        .filter(
          (log) =>
            log.organizationId === organizationId &&
            log.entity === entity &&
            log.entityId === entityId,
        )
        .reverse(),
    );
  }
}

export class InMemoryPasswordResetTokenRepository extends PasswordResetTokenRepository {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  create(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    this.store.passwordResetTokens.push({
      id: randomUUID(),
      usedAt: null,
      createdAt: new Date(),
      ...input,
    });
    return Promise.resolve();
  }

  hasRecentRequest(userId: string, since: Date): Promise<boolean> {
    return Promise.resolve(
      this.store.passwordResetTokens.some(
        (t) => t.userId === userId && t.createdAt >= since,
      ),
    );
  }

  invalidateAllForUser(userId: string): Promise<void> {
    for (const token of this.store.passwordResetTokens) {
      if (token.userId === userId && !token.usedAt) token.usedAt = new Date();
    }
    return Promise.resolve();
  }

  claim(tokenHash: string, now: Date): Promise<{ userId: string } | null> {
    const token = this.store.passwordResetTokens.find(
      (t) => t.tokenHash === tokenHash && !t.usedAt && t.expiresAt > now,
    );
    if (!token) return Promise.resolve(null);
    token.usedAt = now;
    return Promise.resolve({ userId: token.userId });
  }
}

export class InMemoryEmailSender extends EmailSender {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  send(message: EmailMessage): Promise<void> {
    this.store.sentEmails.push(message);
    return Promise.resolve();
  }
}
