import { randomUUID } from 'node:crypto';
import {
  AppointmentRepository,
  PatientDirectory,
  ProfessionalDirectory,
  ProfessionalSettingsRepository,
  TimeBlockRepository,
  type AppointmentFilter,
  type PatientSummary,
  type Professional,
} from '../../src/modules/agenda/domain/agenda.repositories';
import {
  ACTIVE_STATUSES,
  SlotTakenError,
  type AppointmentStatus,
  type AppointmentView,
  type NewAppointment,
} from '../../src/modules/agenda/domain/appointment';
import type { ProfessionalSettings } from '../../src/modules/agenda/domain/professional-settings';
import {
  overlaps,
  type TimeRange,
} from '../../src/modules/agenda/domain/slot-rules';
import type { TimeBlock } from '../../src/modules/agenda/domain/time-block';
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
  appointments: {
    id: string;
    organizationId: string;
    patientId: string;
    professionalId: string;
    startsAt: Date;
    endsAt: Date;
    status: AppointmentStatus;
    recurrenceId: string | null;
  }[] = [];
  timeBlocks: (Omit<TimeBlock, 'professionalName'> & {
    organizationId: string;
  })[] = [];
  professionalSettings: (ProfessionalSettings & { organizationId: string })[] =
    [];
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

export class InMemoryAppointmentRepository extends AppointmentRepository {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  listBetween(
    organizationId: string,
    range: TimeRange,
    filter: AppointmentFilter,
  ): Promise<AppointmentView[]> {
    return Promise.resolve(
      this.store.appointments
        .filter((a) => a.organizationId === organizationId)
        .filter((a) => overlaps(a, range))
        .filter(
          (a) =>
            !filter.professionalId ||
            a.professionalId === filter.professionalId,
        )
        .filter((a) => !filter.patientId || a.patientId === filter.patientId)
        .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
        .map((a) => this.toView(a)),
    );
  }

  findById(
    organizationId: string,
    id: string,
  ): Promise<AppointmentView | null> {
    const found = this.store.appointments.find(
      (a) => a.id === id && a.organizationId === organizationId,
    );
    return Promise.resolve(found ? this.toView(found) : null);
  }

  listBusyRanges(
    organizationId: string,
    professionalId: string,
    range: TimeRange,
    excludeId?: string,
  ): Promise<TimeRange[]> {
    return Promise.resolve(
      this.store.appointments
        .filter((a) => a.organizationId === organizationId)
        .filter((a) => a.professionalId === professionalId)
        .filter((a) => ACTIVE_STATUSES.includes(a.status))
        .filter((a) => a.id !== excludeId)
        .filter((a) => overlaps(a, range))
        .map(({ startsAt, endsAt }) => ({ startsAt, endsAt })),
    );
  }

  createMany(
    organizationId: string,
    items: NewAppointment[],
  ): Promise<AppointmentView[]> {
    // Imita la restricción "appointments_no_overlap" de PostgreSQL: todo o nada.
    const staged = [...this.store.appointments];
    const created: typeof this.store.appointments = [];
    for (const item of items) {
      const clash = [...staged, ...created].some(
        (a) =>
          a.professionalId === item.professionalId &&
          ACTIVE_STATUSES.includes(a.status) &&
          overlaps(a, item),
      );
      if (clash) return Promise.reject(new SlotTakenError());
      created.push({ ...item, organizationId, status: 'SCHEDULED' });
    }
    this.store.appointments.push(...created);
    return Promise.resolve(created.map((a) => this.toView(a)));
  }

  update(
    organizationId: string,
    id: string,
    changes: Partial<TimeRange> & { status?: AppointmentStatus },
  ): Promise<AppointmentView | null> {
    const found = this.store.appointments.find(
      (a) => a.id === id && a.organizationId === organizationId,
    );
    if (!found) return Promise.resolve(null);

    const next = { ...found, ...changes };
    const clash = this.store.appointments.some(
      (a) =>
        a.id !== id &&
        a.professionalId === next.professionalId &&
        ACTIVE_STATUSES.includes(a.status) &&
        ACTIVE_STATUSES.includes(next.status) &&
        overlaps(a, next),
    );
    if (clash) return Promise.reject(new SlotTakenError());

    Object.assign(found, changes);
    return Promise.resolve(this.toView(found));
  }

  cancelFollowing(
    organizationId: string,
    recurrenceId: string,
    from: Date,
  ): Promise<number> {
    let count = 0;
    for (const a of this.store.appointments) {
      if (
        a.organizationId === organizationId &&
        a.recurrenceId === recurrenceId &&
        a.startsAt >= from &&
        ACTIVE_STATUSES.includes(a.status)
      ) {
        a.status = 'CANCELLED';
        count += 1;
      }
    }
    return Promise.resolve(count);
  }

  countActiveOverlapping(
    organizationId: string,
    range: TimeRange,
    professionalId: string | null,
  ): Promise<number> {
    return Promise.resolve(
      this.store.appointments.filter(
        (a) =>
          a.organizationId === organizationId &&
          ACTIVE_STATUSES.includes(a.status) &&
          overlaps(a, range) &&
          (!professionalId || a.professionalId === professionalId),
      ).length,
    );
  }

  private toView(a: InMemoryStore['appointments'][number]): AppointmentView {
    const patient = this.store.patients.find((p) => p.id === a.patientId);
    const professional = this.store.users.find(
      (u) => u.id === a.professionalId,
    );
    return {
      id: a.id,
      startsAt: a.startsAt,
      endsAt: a.endsAt,
      status: a.status,
      recurrenceId: a.recurrenceId,
      patient: {
        id: a.patientId,
        firstName: patient?.firstName ?? '',
        lastName: patient?.lastName ?? '',
      },
      professional: {
        id: a.professionalId,
        firstName: professional?.firstName ?? '',
        lastName: professional?.lastName ?? '',
        profession: professional?.profession ?? null,
      },
    };
  }
}

export class InMemoryTimeBlockRepository extends TimeBlockRepository {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  listBetween(
    organizationId: string,
    range: TimeRange,
    professionalId?: string,
  ): Promise<TimeBlock[]> {
    return Promise.resolve(
      this.store.timeBlocks
        .filter((b) => b.organizationId === organizationId)
        .filter((b) => overlaps(b, range))
        .filter(
          (b) =>
            !professionalId ||
            b.professionalId === null ||
            b.professionalId === professionalId,
        )
        .map((b) => this.toBlock(b)),
    );
  }

  create(
    organizationId: string,
    data: {
      professionalId: string | null;
      startsAt: Date;
      endsAt: Date;
      reason: string;
    },
  ): Promise<TimeBlock> {
    const block = { id: randomUUID(), organizationId, ...data };
    this.store.timeBlocks.push(block);
    return Promise.resolve(this.toBlock(block));
  }

  findById(organizationId: string, id: string): Promise<TimeBlock | null> {
    const block = this.store.timeBlocks.find(
      (b) => b.id === id && b.organizationId === organizationId,
    );
    return Promise.resolve(block ? this.toBlock(block) : null);
  }

  delete(organizationId: string, id: string): Promise<boolean> {
    const before = this.store.timeBlocks.length;
    this.store.timeBlocks = this.store.timeBlocks.filter(
      (b) => !(b.id === id && b.organizationId === organizationId),
    );
    return Promise.resolve(this.store.timeBlocks.length < before);
  }

  private toBlock(b: InMemoryStore['timeBlocks'][number]): TimeBlock {
    const user = this.store.users.find((u) => u.id === b.professionalId);
    return {
      id: b.id,
      professionalId: b.professionalId,
      professionalName: user ? `${user.firstName} ${user.lastName}` : null,
      startsAt: b.startsAt,
      endsAt: b.endsAt,
      reason: b.reason,
    };
  }
}

export class InMemoryProfessionalSettingsRepository extends ProfessionalSettingsRepository {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  find(
    organizationId: string,
    professionalId: string,
  ): Promise<ProfessionalSettings | null> {
    return Promise.resolve(
      this.store.professionalSettings.find(
        (s) =>
          s.organizationId === organizationId &&
          s.professionalId === professionalId,
      ) ?? null,
    );
  }

  listByOrganization(organizationId: string): Promise<ProfessionalSettings[]> {
    return Promise.resolve(
      this.store.professionalSettings.filter(
        (s) => s.organizationId === organizationId,
      ),
    );
  }

  save(organizationId: string, settings: ProfessionalSettings): Promise<void> {
    this.store.professionalSettings = this.store.professionalSettings.filter(
      (s) =>
        !(
          s.organizationId === organizationId &&
          s.professionalId === settings.professionalId
        ),
    );
    this.store.professionalSettings.push({ ...settings, organizationId });
    return Promise.resolve();
  }
}

export class InMemoryProfessionalDirectory extends ProfessionalDirectory {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  list(organizationId: string): Promise<Professional[]> {
    return Promise.resolve(
      this.store.users
        .filter((u) => u.organizationId === organizationId && u.isActive)
        .flatMap((u) =>
          u.profession
            ? [
                {
                  id: u.id,
                  firstName: u.firstName,
                  lastName: u.lastName,
                  profession: u.profession,
                  role: u.role,
                },
              ]
            : [],
        ),
    );
  }

  async find(organizationId: string, id: string): Promise<Professional | null> {
    return (await this.list(organizationId)).find((p) => p.id === id) ?? null;
  }
}

export class InMemoryPatientDirectory extends PatientDirectory {
  constructor(private readonly store: InMemoryStore) {
    super();
  }

  find(organizationId: string, id: string): Promise<PatientSummary | null> {
    const patient = this.store.patients.find(
      (p) => p.id === id && p.organizationId === organizationId,
    );
    return Promise.resolve(
      patient
        ? {
            id: patient.id,
            firstName: patient.firstName,
            lastName: patient.lastName,
            status: patient.status,
          }
        : null,
    );
  }
}
