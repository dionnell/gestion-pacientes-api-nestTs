import { Server } from 'http';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DateTime } from 'luxon';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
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

const ZONE = 'America/Santiago';
const PASSWORD = 'una-clave-bastante-larga';
const MONDAY = 1;
const TUESDAY = 2;
const WEDNESDAY = 3;
const FRIDAY = 5;
const SATURDAY = 6;

/** Próxima fecha (AAAA-MM-DD, hora de Chile) de ese día de la semana, al menos N semanas adelante. */
function futureDate(weekday: number, weeksAhead = 2): string {
  const base = DateTime.now()
    .setZone(ZONE)
    .startOf('day')
    .plus({ weeks: weeksAhead });
  const diff = (weekday - base.weekday + 7) % 7;
  return base.plus({ days: diff }).toFormat('yyyy-LL-dd');
}

const localTime = (iso: string): string =>
  DateTime.fromISO(iso, { zone: 'utc' }).setZone(ZONE).toFormat('HH:mm');
const localDate = (iso: string): string =>
  DateTime.fromISO(iso, { zone: 'utc' }).setZone(ZONE).toFormat('yyyy-LL-dd');
const minutesBetween = (a: string, b: string): number =>
  (new Date(b).getTime() - new Date(a).getTime()) / 60_000;

interface AuthBody {
  accessToken: string;
  user: { id: string };
}
interface AppointmentBody {
  id: string;
  startsAt: string;
  endsAt: string;
  status: string;
  recurrenceId: string | null;
  professional: { id: string };
}
interface CreatedBody {
  created: AppointmentBody[];
  skipped: { date: string; reason: string }[];
}
interface AgendaBody {
  timeZone: string;
  appointments: AppointmentBody[];
  blocks: { id: string; reason: string }[];
}
interface ConflictBody {
  message: string;
  conflicts: { date: string; time: string; reason: string }[];
}
interface SettingsBody {
  appointmentDurationMinutes: number;
  workingHours: Record<string, { start: string; end: string } | null>;
}

describe('Agenda: citas, horarios, bloqueos y sesiones recurrentes (e2e)', () => {
  let app: INestApplication;
  let http: Server;
  let counter = 0;

  beforeAll(async () => {
    const store = new InMemoryStore();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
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
  });

  afterAll(async () => {
    await app.close();
  });

  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  /** Crea una consulta nueva: el administrador es además kinesiólogo, con un paciente registrado. */
  async function newClinic() {
    counter += 1;
    const registered = (
      await request(http)
        .post('/api/auth/register')
        .send({
          organizationName: `Consulta ${counter}`,
          firstName: 'Ana',
          lastName: 'Admin',
          email: `agenda-admin${counter}@correo.cl`,
          password: PASSWORD,
          profession: 'KINESIOLOGIST',
        })
        .expect(201)
    ).body as AuthBody;
    const admin = { token: registered.accessToken, id: registered.user.id };
    const patient = await addPatient(admin.token);
    return { admin, patient };
  }

  async function addPatient(
    token: string,
    lastName = 'Rojas',
  ): Promise<string> {
    const response = await request(http)
      .post('/api/patients')
      .set(bearer(token))
      .send({ firstName: 'Camila', lastName })
      .expect(201);
    return (response.body as { id: string }).id;
  }

  async function addMember(
    adminToken: string,
    role: 'PROFESSIONAL' | 'SECRETARY',
  ) {
    counter += 1;
    const email = `agenda-${role.toLowerCase()}${counter}@correo.cl`;
    const created = (
      await request(http)
        .post('/api/users')
        .set(bearer(adminToken))
        .send({
          email,
          password: PASSWORD,
          firstName: role === 'PROFESSIONAL' ? 'Pablo' : 'Sofía',
          lastName: 'Equipo',
          role,
          profession: role === 'PROFESSIONAL' ? 'PSYCHOLOGIST' : undefined,
        })
        .expect(201)
    ).body as { id: string };
    const login = (
      await request(http)
        .post('/api/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200)
    ).body as AuthBody;
    return { token: login.accessToken, id: created.id };
  }

  const book = (token: string, body: Record<string, unknown>) =>
    request(http).post('/api/appointments').set(bearer(token)).send(body);

  const getAgenda = async (
    token: string,
    from: string,
    to: string,
    professionalId?: string,
  ) =>
    (
      await request(http)
        .get('/api/agenda')
        .query({ from, to, professionalId })
        .set(bearer(token))
        .expect(200)
    ).body as AgendaBody;

  describe('configuración del profesional', () => {
    it('por defecto atiende de lunes a viernes de 10:00 a 18:00 con citas de 45 minutos', async () => {
      const { admin } = await newClinic();

      const response = await request(http)
        .get('/api/professionals')
        .set(bearer(admin.token))
        .expect(200);
      const professional = (
        response.body as { id: string; settings: SettingsBody }[]
      ).find((p) => p.id === admin.id);

      expect(professional?.settings.appointmentDurationMinutes).toBe(45);
      expect(professional?.settings.workingHours['1']).toEqual({
        start: '10:00',
        end: '18:00',
      });
      expect(professional?.settings.workingHours['5']).toEqual({
        start: '10:00',
        end: '18:00',
      });
      expect(professional?.settings.workingHours['6']).toBeNull();
      expect(professional?.settings.workingHours['7']).toBeNull();
    });

    it('el profesional configura la duración (mínimo 45 minutos) y su horario', async () => {
      const { admin } = await newClinic();
      const hours = {
        '1': { start: '09:00', end: '13:00' },
        '2': null,
        '3': null,
        '4': null,
        '5': null,
        '6': null,
        '7': null,
      };

      await request(http)
        .put(`/api/professionals/${admin.id}/settings`)
        .set(bearer(admin.token))
        .send({ appointmentDurationMinutes: 44, workingHours: hours })
        .expect(400);
      await request(http)
        .put(`/api/professionals/${admin.id}/settings`)
        .set(bearer(admin.token))
        .send({ appointmentDurationMinutes: 47, workingHours: hours })
        .expect(400);
      await request(http)
        .put(`/api/professionals/${admin.id}/settings`)
        .set(bearer(admin.token))
        .send({
          appointmentDurationMinutes: 60,
          workingHours: { ...hours, '1': { start: '13:00', end: '09:00' } },
        })
        .expect(400);

      const saved = await request(http)
        .put(`/api/professionals/${admin.id}/settings`)
        .set(bearer(admin.token))
        .send({ appointmentDurationMinutes: 60, workingHours: hours })
        .expect(200);
      expect((saved.body as SettingsBody).appointmentDurationMinutes).toBe(60);

      const read = await request(http)
        .get(`/api/professionals/${admin.id}/settings`)
        .set(bearer(admin.token))
        .expect(200);
      expect((read.body as SettingsBody).workingHours['1']).toEqual({
        start: '09:00',
        end: '13:00',
      });
    });

    it('solo el administrador o el propio profesional cambian el horario', async () => {
      const { admin } = await newClinic();
      const otherProfessional = await addMember(admin.token, 'PROFESSIONAL');
      const secretary = await addMember(admin.token, 'SECRETARY');
      const body = { appointmentDurationMinutes: 50, workingHours: {} };

      await request(http)
        .put(`/api/professionals/${admin.id}/settings`)
        .set(bearer(secretary.token))
        .send(body)
        .expect(403);
      await request(http)
        .put(`/api/professionals/${admin.id}/settings`)
        .set(bearer(otherProfessional.token))
        .send(body)
        .expect(403);
      // El propio profesional y el administrador sí pueden.
      await request(http)
        .put(`/api/professionals/${otherProfessional.id}/settings`)
        .set(bearer(otherProfessional.token))
        .send(body)
        .expect(200);
      await request(http)
        .put(`/api/professionals/${otherProfessional.id}/settings`)
        .set(bearer(admin.token))
        .send(body)
        .expect(200);
    });
  });

  describe('agendar una cita', () => {
    it('usa la duración del profesional y guarda la hora en UTC, mostrada en hora de Chile', async () => {
      const { admin, patient } = await newClinic();
      const date = futureDate(MONDAY);
      await request(http)
        .put(`/api/professionals/${admin.id}/settings`)
        .set(bearer(admin.token))
        .send({
          appointmentDurationMinutes: 60,
          workingHours: { '1': { start: '10:00', end: '18:00' } },
        })
        .expect(200);

      const response = await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date,
        time: '10:00',
      }).expect(201);
      const [created] = (response.body as CreatedBody).created;

      expect(minutesBetween(created.startsAt, created.endsAt)).toBe(60);
      expect(localTime(created.startsAt)).toBe('10:00');
      expect(localDate(created.startsAt)).toBe(date);
      expect(created.status).toBe('SCHEDULED');
      expect(created.recurrenceId).toBeNull();
    });

    it('permite elegir otra duración en una cita, siempre de 45 minutos o más', async () => {
      const { admin, patient } = await newClinic();
      const date = futureDate(TUESDAY);
      const base = {
        patientId: patient,
        professionalId: admin.id,
        date,
        time: '10:00',
      };

      await book(admin.token, { ...base, durationMinutes: 30 }).expect(400);
      await book(admin.token, { ...base, durationMinutes: 47 }).expect(400);
      await book(admin.token, { ...base, time: '10:03' }).expect(400);
      const ok = await book(admin.token, {
        ...base,
        durationMinutes: 90,
      }).expect(201);

      const [created] = (ok.body as CreatedBody).created;
      expect(minutesBetween(created.startsAt, created.endsAt)).toBe(90);
    });

    it('no deja agendar fuera del horario de atención (10:00 a 18:00)', async () => {
      const { admin, patient } = await newClinic();
      const base = { patientId: patient, professionalId: admin.id };

      const early = await book(admin.token, {
        ...base,
        date: futureDate(WEDNESDAY),
        time: '09:15',
      }).expect(409);
      expect((early.body as ConflictBody).conflicts[0].reason).toBe(
        'OUTSIDE_HOURS',
      );
      await book(admin.token, {
        ...base,
        date: futureDate(WEDNESDAY),
        time: '17:30',
      }).expect(409); // termina 18:15
      await book(admin.token, {
        ...base,
        date: futureDate(SATURDAY),
        time: '11:00',
      }).expect(409);
      await book(admin.token, {
        ...base,
        date: futureDate(WEDNESDAY),
        time: '17:15',
      }).expect(201); // termina 18:00
    });

    it('no deja agendar en el pasado ni para pacientes archivados o inexistentes', async () => {
      const { admin, patient } = await newClinic();
      const yesterday = DateTime.now()
        .setZone(ZONE)
        .minus({ days: 3 })
        .toFormat('yyyy-LL-dd');

      const past = await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date: yesterday,
        time: '10:00',
      }).expect(409);
      expect((past.body as ConflictBody).conflicts[0].reason).toBe('PAST');

      await book(admin.token, {
        patientId: '4f0c6fd6-4d33-4a8e-8b43-1d7a2a1b9c11',
        professionalId: admin.id,
        date: futureDate(MONDAY),
        time: '10:00',
      }).expect(404);
      await request(http)
        .post(`/api/patients/${patient}/archive`)
        .set(bearer(admin.token))
        .expect(200);
      await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date: futureDate(MONDAY),
        time: '10:00',
      }).expect(409);
    });

    it('un profesional no puede tener dos citas a la vez, pero otro profesional sí', async () => {
      const { admin, patient } = await newClinic();
      const other = await addMember(admin.token, 'PROFESSIONAL');
      const date = futureDate(FRIDAY);
      const slot = { patientId: patient, date, time: '10:00' };

      await book(admin.token, { ...slot, professionalId: admin.id }).expect(
        201,
      );
      const clash = await book(admin.token, {
        ...slot,
        professionalId: admin.id,
        time: '10:30',
      }).expect(409);
      expect((clash.body as ConflictBody).conflicts[0].reason).toBe('OVERLAP');
      // Justo al terminar la anterior (10:45) sí se puede.
      await book(admin.token, {
        ...slot,
        professionalId: admin.id,
        time: '10:45',
      }).expect(201);
      // Otro profesional a la misma hora no choca.
      await book(admin.token, { ...slot, professionalId: other.id }).expect(
        201,
      );
    });
  });

  describe('bloqueos de horario y feriados', () => {
    it('un bloqueo de toda la consulta (feriado) impide agendar ese día a cualquier profesional', async () => {
      const { admin, patient } = await newClinic();
      const secretary = await addMember(admin.token, 'SECRETARY');
      const holiday = futureDate(WEDNESDAY);

      await request(http)
        .post('/api/time-blocks')
        .set(bearer(secretary.token))
        .send({ startDate: holiday, allDay: true, reason: 'Feriado' })
        .expect(201);

      const blocked = await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date: holiday,
        time: '11:00',
      }).expect(409);
      expect((blocked.body as ConflictBody).conflicts[0].reason).toBe(
        'BLOCKED',
      );
      await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date: futureDate(FRIDAY),
        time: '11:00',
      }).expect(201);
    });

    it('un bloqueo por horas (almuerzo) solo cubre ese tramo y se puede quitar', async () => {
      const { admin, patient } = await newClinic();
      const date = futureDate(TUESDAY, 3);
      const block = (
        await request(http)
          .post('/api/time-blocks')
          .set(bearer(admin.token))
          .send({
            professionalId: admin.id,
            startDate: date,
            allDay: false,
            startTime: '13:00',
            endTime: '14:00',
            reason: 'Almuerzo',
          })
          .expect(201)
      ).body as { block: { id: string } };

      await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date,
        time: '13:00',
      }).expect(409);
      await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date,
        time: '14:00',
      }).expect(201);

      await request(http)
        .delete(`/api/time-blocks/${block.block.id}`)
        .set(bearer(admin.token))
        .expect(204);
      await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date,
        time: '13:00',
      }).expect(201);
    });

    it('avisa cuántas citas ya agendadas quedan dentro del bloqueo (no las cancela)', async () => {
      const { admin, patient } = await newClinic();
      const date = futureDate(FRIDAY, 3);
      await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date,
        time: '10:00',
      }).expect(201);

      const response = await request(http)
        .post('/api/time-blocks')
        .set(bearer(admin.token))
        .send({
          professionalId: admin.id,
          startDate: date,
          allDay: true,
          reason: 'Capacitación',
        })
        .expect(201);

      expect(
        (response.body as { affectedAppointments: number })
          .affectedAppointments,
      ).toBe(1);
      expect(
        (await getAgenda(admin.token, date, date)).appointments,
      ).toHaveLength(1);
    });

    it('valida los bloqueos y respeta los permisos', async () => {
      const { admin } = await newClinic();
      const professional = await addMember(admin.token, 'PROFESSIONAL');
      const date = futureDate(MONDAY, 3);

      // Un profesional no puede bloquear a toda la consulta ni la agenda de otro.
      await request(http)
        .post('/api/time-blocks')
        .set(bearer(professional.token))
        .send({ startDate: date, allDay: true, reason: 'x' })
        .expect(403);
      await request(http)
        .post('/api/time-blocks')
        .set(bearer(professional.token))
        .send({
          professionalId: admin.id,
          startDate: date,
          allDay: true,
          reason: 'x',
        })
        .expect(403);
      await request(http)
        .post('/api/time-blocks')
        .set(bearer(professional.token))
        .send({
          professionalId: professional.id,
          startDate: date,
          allDay: true,
          reason: 'Vacaciones',
        })
        .expect(201);
      // Datos inválidos.
      await request(http)
        .post('/api/time-blocks')
        .set(bearer(admin.token))
        .send({
          startDate: date,
          allDay: false,
          startTime: '14:00',
          endTime: '13:00',
          reason: 'x',
        })
        .expect(400);
      await request(http)
        .post('/api/time-blocks')
        .set(bearer(admin.token))
        .send({ startDate: date, allDay: false, reason: 'x' })
        .expect(400);
      await request(http)
        .post('/api/time-blocks')
        .set(bearer(admin.token))
        .send({ startDate: date, allDay: true, reason: '' })
        .expect(400);
    });
  });

  describe('sesiones recurrentes', () => {
    it('crea una serie semanal (ej: todos los martes a las 10:00 durante 8 semanas)', async () => {
      const { admin, patient } = await newClinic();
      const start = futureDate(TUESDAY);

      const response = await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date: start,
        time: '10:00',
        recurrence: { everyWeeks: 1, occurrences: 8 },
      }).expect(201);
      const { created, skipped } = response.body as CreatedBody;

      expect(created).toHaveLength(8);
      expect(skipped).toHaveLength(0);
      expect(new Set(created.map((a) => a.recurrenceId)).size).toBe(1);
      expect(created[0].recurrenceId).not.toBeNull();
      expect(created.every((a) => localTime(a.startsAt) === '10:00')).toBe(
        true,
      );
      expect(
        created.map((a) => DateTime.fromISO(a.startsAt).setZone(ZONE).weekday),
      ).toEqual(Array(8).fill(TUESDAY));
      expect(localDate(created[1].startsAt)).toBe(
        DateTime.fromISO(start).plus({ weeks: 1 }).toFormat('yyyy-LL-dd'),
      );
    });

    it('permite varios días por semana y repetir cada 2 semanas', async () => {
      const { admin, patient } = await newClinic();
      const monday = futureDate(MONDAY);

      const multi = await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date: monday,
        time: '11:00',
        recurrence: { everyWeeks: 1, weekdays: [1, 3, 5], occurrences: 6 },
      }).expect(201);
      const weekdays = (multi.body as CreatedBody).created.map(
        (a) => DateTime.fromISO(a.startsAt).setZone(ZONE).weekday,
      );
      expect(weekdays).toEqual([1, 3, 5, 1, 3, 5]);

      const biweekly = await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date: monday,
        time: '15:00',
        recurrence: { everyWeeks: 2, occurrences: 3 },
      }).expect(201);
      const dates = (biweekly.body as CreatedBody).created.map((a) =>
        localDate(a.startsAt),
      );
      expect(dates).toEqual([
        monday,
        DateTime.fromISO(monday).plus({ weeks: 2 }).toFormat('yyyy-LL-dd'),
        DateTime.fromISO(monday).plus({ weeks: 4 }).toFormat('yyyy-LL-dd'),
      ]);
    });

    it('si alguna sesión choca, rechaza toda la serie y dice cuáles; no deja nada a medias', async () => {
      const { admin, patient } = await newClinic();
      const start = futureDate(WEDNESDAY, 3);
      const third = DateTime.fromISO(start)
        .plus({ weeks: 2 })
        .toFormat('yyyy-LL-dd');
      await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date: third,
        time: '10:00',
      }).expect(201);

      const response = await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date: start,
        time: '10:00',
        recurrence: { everyWeeks: 1, occurrences: 4 },
      }).expect(409);
      const body = response.body as ConflictBody;

      expect(body.conflicts).toEqual([
        { date: third, time: '10:00', reason: 'OVERLAP' },
      ]);
      expect(body.message).toBe('1 de 4 sesiones no se pueden agendar');
      const agenda = await getAgenda(
        admin.token,
        start,
        DateTime.fromISO(start).plus({ weeks: 5 }).toFormat('yyyy-LL-dd'),
      );
      expect(agenda.appointments).toHaveLength(1);
    });

    it('con skipConflicts agenda las sesiones libres y devuelve las omitidas', async () => {
      const { admin, patient } = await newClinic();
      const start = futureDate(WEDNESDAY, 4);
      const second = DateTime.fromISO(start)
        .plus({ weeks: 1 })
        .toFormat('yyyy-LL-dd');
      await request(http)
        .post('/api/time-blocks')
        .set(bearer(admin.token))
        .send({ startDate: second, allDay: true, reason: 'Feriado' })
        .expect(201);

      const response = await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date: start,
        time: '10:00',
        recurrence: { everyWeeks: 1, occurrences: 3 },
        skipConflicts: true,
      }).expect(201);
      const body = response.body as CreatedBody;

      expect(body.created).toHaveLength(2);
      expect(body.skipped).toEqual([
        { date: second, time: '10:00', reason: 'BLOCKED' },
      ]);
    });

    it('valida la configuración de la repetición', async () => {
      const { admin, patient } = await newClinic();
      const base = {
        patientId: patient,
        professionalId: admin.id,
        date: futureDate(MONDAY),
        time: '10:00',
      };

      await book(admin.token, {
        ...base,
        recurrence: { everyWeeks: 1, occurrences: 1 },
      }).expect(400);
      await book(admin.token, {
        ...base,
        recurrence: { everyWeeks: 1, occurrences: 61 },
      }).expect(400);
      await book(admin.token, {
        ...base,
        recurrence: { everyWeeks: 5, occurrences: 4 },
      }).expect(400);
      await book(admin.token, {
        ...base,
        recurrence: { everyWeeks: 1, weekdays: [0, 8], occurrences: 4 },
      }).expect(400);
    });

    it('cancelar la serie cancela esta cita y las siguientes, no las anteriores', async () => {
      const { admin, patient } = await newClinic();
      const start = futureDate(THURSDAY_DAY(), 3);
      const created = (
        (
          await book(admin.token, {
            patientId: patient,
            professionalId: admin.id,
            date: start,
            time: '10:00',
            recurrence: { everyWeeks: 1, occurrences: 5 },
          }).expect(201)
        ).body as CreatedBody
      ).created;

      const result = await request(http)
        .post(`/api/appointments/${created[2].id}/cancel-series`)
        .set(bearer(admin.token))
        .expect(200);
      expect((result.body as { cancelled: number }).cancelled).toBe(3);

      const agenda = await getAgenda(
        admin.token,
        start,
        DateTime.fromISO(start).plus({ weeks: 5 }).toFormat('yyyy-LL-dd'),
      );
      expect(agenda.appointments.map((a) => a.status)).toEqual([
        'SCHEDULED',
        'SCHEDULED',
        'CANCELLED',
        'CANCELLED',
        'CANCELLED',
      ]);

      const single = await book(admin.token, {
        patientId: patient,
        professionalId: admin.id,
        date: DateTime.fromISO(start).plus({ weeks: 5 }).toFormat('yyyy-LL-dd'),
        time: '12:00',
      }).expect(201);
      await request(http)
        .post(
          `/api/appointments/${(single.body as CreatedBody).created[0].id}/cancel-series`,
        )
        .set(bearer(admin.token))
        .expect(400);
    });
  });

  describe('estados, reprogramación y permisos', () => {
    it('confirma, cancela y libera el horario; una cita futura no puede quedar "realizada"', async () => {
      const { admin, patient } = await newClinic();
      const date = futureDate(MONDAY, 3);
      const slot = {
        patientId: patient,
        professionalId: admin.id,
        date,
        time: '10:00',
      };
      const appointment = (
        (await book(admin.token, slot).expect(201)).body as CreatedBody
      ).created[0];
      const setStatus = (status: string) =>
        request(http)
          .patch(`/api/appointments/${appointment.id}/status`)
          .set(bearer(admin.token))
          .send({ status });

      expect(
        ((await setStatus('CONFIRMED').expect(200)).body as AppointmentBody)
          .status,
      ).toBe('CONFIRMED');
      await setStatus('COMPLETED').expect(409);
      await setStatus('NO_SHOW').expect(409);
      await setStatus('INVENTADO').expect(400);
      await book(admin.token, slot).expect(409);

      await setStatus('CANCELLED').expect(200);
      await setStatus('CONFIRMED').expect(409); // una cancelada no se reactiva
      await book(admin.token, slot).expect(201); // el horario quedó libre
    });

    it('reprograma una cita a otro horario libre y vuelve a quedar "agendada"', async () => {
      const { admin, patient } = await newClinic();
      const date = futureDate(TUESDAY, 3);
      const first = (
        (
          await book(admin.token, {
            patientId: patient,
            professionalId: admin.id,
            date,
            time: '10:00',
          }).expect(201)
        ).body as CreatedBody
      ).created[0];
      const second = (
        (
          await book(admin.token, {
            patientId: patient,
            professionalId: admin.id,
            date,
            time: '12:00',
          }).expect(201)
        ).body as CreatedBody
      ).created[0];
      await request(http)
        .patch(`/api/appointments/${first.id}/status`)
        .set(bearer(admin.token))
        .send({ status: 'CONFIRMED' })
        .expect(200);

      const move = (id: string, time: string) =>
        request(http)
          .patch(`/api/appointments/${id}/reschedule`)
          .set(bearer(admin.token))
          .send({ date, time });

      await move(first.id, '12:15').expect(409); // choca con la otra
      await move(first.id, '09:00').expect(409); // fuera de horario
      const moved = (await move(first.id, '10:15').expect(200))
        .body as AppointmentBody; // se solapa con su propio horario anterior: se permite
      expect(localTime(moved.startsAt)).toBe('10:15');
      expect(moved.status).toBe('SCHEDULED');
      expect(second.id).not.toBe(first.id);
    });

    it('un profesional solo gestiona y ve su propia agenda; secretaría y administración ven todas', async () => {
      const { admin, patient } = await newClinic();
      const other = await addMember(admin.token, 'PROFESSIONAL');
      const secretary = await addMember(admin.token, 'SECRETARY');
      const date = futureDate(WEDNESDAY, 3);
      const mine = (
        (
          await book(admin.token, {
            patientId: patient,
            professionalId: admin.id,
            date,
            time: '10:00',
          }).expect(201)
        ).body as CreatedBody
      ).created[0];
      await book(secretary.token, {
        patientId: patient,
        professionalId: other.id,
        date,
        time: '10:00',
      }).expect(201);

      // El otro profesional no puede agendar, mover ni cambiar la agenda de Ana.
      await book(other.token, {
        patientId: patient,
        professionalId: admin.id,
        date,
        time: '12:00',
      }).expect(403);
      await request(http)
        .patch(`/api/appointments/${mine.id}/status`)
        .set(bearer(other.token))
        .send({ status: 'CONFIRMED' })
        .expect(403);
      await request(http)
        .patch(`/api/appointments/${mine.id}/reschedule`)
        .set(bearer(other.token))
        .send({ date, time: '14:00' })
        .expect(403);
      await request(http)
        .get('/api/agenda')
        .query({ from: date, to: date, professionalId: admin.id })
        .set(bearer(other.token))
        .expect(403);

      // Sin indicar profesional, ve solo la suya.
      expect(
        (await getAgenda(other.token, date, date)).appointments.map(
          (a) => a.professional.id,
        ),
      ).toEqual([other.id]);
      // Secretaría ve a todos o filtra por profesional; administración también.
      expect(
        (await getAgenda(secretary.token, date, date)).appointments,
      ).toHaveLength(2);
      expect(
        (
          await getAgenda(secretary.token, date, date, admin.id)
        ).appointments.map((a) => a.id),
      ).toEqual([mine.id]);
      expect(
        (await getAgenda(admin.token, date, date)).appointments,
      ).toHaveLength(2);
    });

    it('valida el rango de fechas de la agenda y devuelve la zona horaria', async () => {
      const { admin } = await newClinic();
      const from = futureDate(MONDAY);

      await request(http)
        .get('/api/agenda')
        .query({
          from,
          to: DateTime.fromISO(from).plus({ days: 60 }).toFormat('yyyy-LL-dd'),
        })
        .set(bearer(admin.token))
        .expect(400);
      await request(http)
        .get('/api/agenda')
        .query({ from: '2026-13-45', to: '2026-13-46' })
        .set(bearer(admin.token))
        .expect(400);
      await request(http)
        .get('/api/agenda')
        .query({
          from,
          to: DateTime.fromISO(from).minus({ days: 1 }).toFormat('yyyy-LL-dd'),
        })
        .set(bearer(admin.token))
        .expect(400);
      expect((await getAgenda(admin.token, from, from)).timeZone).toBe(
        'America/Santiago',
      );
    });
  });

  describe('aislamiento entre organizaciones', () => {
    it('otra consulta no ve ni modifica las citas, ni usa sus pacientes o profesionales', async () => {
      const clinicA = await newClinic();
      const clinicB = await newClinic();
      const date = futureDate(THURSDAY_DAY(), 3);
      const appointment = (
        (
          await book(clinicA.admin.token, {
            patientId: clinicA.patient,
            professionalId: clinicA.admin.id,
            date,
            time: '10:00',
          }).expect(201)
        ).body as CreatedBody
      ).created[0];

      expect(
        (await getAgenda(clinicB.admin.token, date, date)).appointments,
      ).toHaveLength(0);
      await request(http)
        .patch(`/api/appointments/${appointment.id}/status`)
        .set(bearer(clinicB.admin.token))
        .send({ status: 'CONFIRMED' })
        .expect(404);
      await request(http)
        .patch(`/api/appointments/${appointment.id}/reschedule`)
        .set(bearer(clinicB.admin.token))
        .send({ date, time: '11:00' })
        .expect(404);
      await request(http)
        .post(`/api/appointments/${appointment.id}/cancel-series`)
        .set(bearer(clinicB.admin.token))
        .expect(404);
      await book(clinicB.admin.token, {
        patientId: clinicA.patient,
        professionalId: clinicB.admin.id,
        date,
        time: '10:00',
      }).expect(404);
      await book(clinicB.admin.token, {
        patientId: clinicB.patient,
        professionalId: clinicA.admin.id,
        date,
        time: '10:00',
      }).expect(404);
      await request(http)
        .get(`/api/professionals/${clinicA.admin.id}/settings`)
        .set(bearer(clinicB.admin.token))
        .expect(404);

      // El mismo horario en la otra consulta está libre.
      await book(clinicB.admin.token, {
        patientId: clinicB.patient,
        professionalId: clinicB.admin.id,
        date,
        time: '10:00',
      }).expect(201);
      expect(
        (await getAgenda(clinicA.admin.token, date, date)).appointments,
      ).toHaveLength(1);
    });

    it('exige estar autenticado', async () => {
      await request(http)
        .get('/api/agenda')
        .query({ from: '2026-12-21', to: '2026-12-21' })
        .expect(401);
      await request(http).post('/api/appointments').send({}).expect(401);
    });
  });
});

function THURSDAY_DAY(): number {
  return 4;
}
