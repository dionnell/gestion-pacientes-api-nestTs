import { Server } from 'http';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { Clock } from '../src/common/time/clock';
import { localToUtc } from '../src/common/time/clinic-time';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AuditLogRepository } from '../src/modules/audit/domain/audit-log.repository';
import {
  AppointmentRepository,
  PatientDirectory,
  ProfessionalDirectory,
  ProfessionalSettingsRepository,
  TimeBlockRepository,
} from '../src/modules/agenda/domain/agenda.repositories';
import { AccountRepository } from '../src/modules/auth/domain/account.repository';
import { RefreshTokenRepository } from '../src/modules/auth/domain/refresh-token.repository';
import {
  ConsentRepository,
  PatientRepository,
} from '../src/modules/patients/domain/patient.repository';
import { UserRepository } from '../src/modules/users/domain/user.repository';
import {
  InMemoryAccountRepository,
  InMemoryAppointmentRepository,
  InMemoryAuditLogRepository,
  InMemoryConsentRepository,
  InMemoryPatientDirectory,
  InMemoryPatientRepository,
  InMemoryProfessionalDirectory,
  InMemoryProfessionalSettingsRepository,
  InMemoryRefreshTokenRepository,
  InMemoryStore,
  InMemoryTimeBlockRepository,
  InMemoryUserRepository,
} from './support/in-memory-store';

const PASSWORD = 'una-clave-bastante-larga';
// Hoy es viernes 18 de diciembre de 2026, a las 17:00 hora de Chile.
const TODAY = '2026-12-18';
const NEXT_WEEK = '2026-12-28';

interface AuthBody {
  accessToken: string;
  user: { id: string };
}
interface CreatedBody {
  created: { id: string; startsAt: string }[];
}
interface ConflictBody {
  message: string;
  conflicts: { date: string; time: string; reason: string }[];
}

describe('Agenda: no se puede agendar antes de la hora actual (e2e, reloj fijo a las 17:00)', () => {
  let app: INestApplication;
  let http: Server;
  let nowRef: Date;
  let token: string;
  let professionalId: string;
  let patientId: string;

  beforeAll(async () => {
    nowRef = localToUtc(TODAY, '17:00') as Date;
    const store = new InMemoryStore();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue({ now: () => nowRef })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(AccountRepository)
      .useValue(new InMemoryAccountRepository(store))
      .overrideProvider(RefreshTokenRepository)
      .useValue(new InMemoryRefreshTokenRepository(store))
      .overrideProvider(UserRepository)
      .useValue(new InMemoryUserRepository(store))
      .overrideProvider(PatientRepository)
      .useValue(new InMemoryPatientRepository(store))
      .overrideProvider(ConsentRepository)
      .useValue(new InMemoryConsentRepository(store))
      .overrideProvider(AuditLogRepository)
      .useValue(new InMemoryAuditLogRepository(store))
      .overrideProvider(AppointmentRepository)
      .useValue(new InMemoryAppointmentRepository(store))
      .overrideProvider(TimeBlockRepository)
      .useValue(new InMemoryTimeBlockRepository(store))
      .overrideProvider(ProfessionalSettingsRepository)
      .useValue(new InMemoryProfessionalSettingsRepository(store))
      .overrideProvider(ProfessionalDirectory)
      .useValue(new InMemoryProfessionalDirectory(store))
      .overrideProvider(PatientDirectory)
      .useValue(new InMemoryPatientDirectory(store))
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = app.getHttpServer() as Server;

    const registered = (
      await request(http)
        .post('/api/auth/register')
        .send({
          organizationName: 'Consulta Reloj',
          firstName: 'Ana',
          lastName: 'Admin',
          email: 'reloj@correo.cl',
          password: PASSWORD,
          profession: 'KINESIOLOGIST',
        })
        .expect(201)
    ).body as AuthBody;
    token = registered.accessToken;
    professionalId = registered.user.id;
    patientId = (
      (
        await request(http)
          .post('/api/patients')
          .set(auth())
          .send({ firstName: 'Camila', lastName: 'Rojas' })
          .expect(201)
      ).body as { id: string }
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  const auth = () => ({ Authorization: `Bearer ${token}` });
  const book = (
    date: string,
    time: string,
    extra: Record<string, unknown> = {},
  ) =>
    request(http)
      .post('/api/appointments')
      .set(auth())
      .send({ patientId, professionalId, date, time, ...extra });

  it('a las 17:00 no deja agendar a las 16:55 ni a las 17:00, pero sí a las 17:05', async () => {
    const early = await book(TODAY, '16:55').expect(409);
    expect((early.body as ConflictBody).conflicts[0].reason).toBe('PAST');
    expect((early.body as ConflictBody).message).toContain('posterior');

    await book(TODAY, '17:00').expect(409);
    await book(TODAY, '17:05').expect(201); // 17:05 a 17:50, dentro del horario (hasta las 18:00)
  });

  it('tampoco deja agendar más temprano el mismo día', async () => {
    await book(TODAY, '10:00').expect(409);
    await book(TODAY, '15:30').expect(409);
  });

  it('en una serie, la primera sesión también debe ser posterior a la hora actual', async () => {
    const past = await book(TODAY, '12:00', {
      recurrence: { everyWeeks: 1, occurrences: 3 },
    }).expect(409);
    expect((past.body as ConflictBody).conflicts).toEqual([
      { date: TODAY, time: '12:00', reason: 'PAST' },
    ]);

    // Con skipConflicts agenda solo las sesiones futuras.
    const skipped = await book(TODAY, '12:00', {
      recurrence: { everyWeeks: 1, occurrences: 3 },
      skipConflicts: true,
    }).expect(201);
    expect(
      (skipped.body as { created: unknown[]; skipped: { reason: string }[] })
        .created,
    ).toHaveLength(2);
    expect(
      (skipped.body as { skipped: { reason: string }[] }).skipped[0].reason,
    ).toBe('PAST');
  });

  it('reprogramar tampoco puede mover la cita a una hora que ya pasó', async () => {
    const created = (
      (await book(NEXT_WEEK, '11:00').expect(201)).body as CreatedBody
    ).created[0];
    const move = (date: string, time: string) =>
      request(http)
        .patch(`/api/appointments/${created.id}/reschedule`)
        .set(auth())
        .send({ date, time });

    await move(TODAY, '16:59').expect(400); // 16:59 no es múltiplo de 5
    await move(TODAY, '16:55').expect(409);
    await move(TODAY, '17:00').expect(409);
    await move('2026-12-17', '11:00').expect(409);

    // Un rato antes (14:00), moverla a las 14:30 de hoy sí es posible: es posterior a la hora actual.
    nowRef = localToUtc(TODAY, '14:00') as Date;
    await move(TODAY, '13:55').expect(409);
    await move(TODAY, '14:30').expect(200);
    nowRef = localToUtc(TODAY, '17:00') as Date;
  });

  it('con el paso del tiempo, un horario que antes era válido deja de serlo', async () => {
    await book('2026-12-21', '10:00').expect(201);
    nowRef = localToUtc('2026-12-21', '10:30') as Date; // ya pasaron las 10:00 del lunes 21

    await book('2026-12-21', '10:00').expect(409);
    await book('2026-12-21', '11:00').expect(201);
  });
});
