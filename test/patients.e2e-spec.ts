import { Server } from 'http';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AccountRepository } from '../src/modules/auth/domain/account.repository';
import { RefreshTokenRepository } from '../src/modules/auth/domain/refresh-token.repository';
import { AuditLogRepository } from '../src/modules/audit/domain/audit-log.repository';
import {
  ConsentRepository,
  PatientRepository,
} from '../src/modules/patients/domain/patient.repository';
import { UserRepository } from '../src/modules/users/domain/user.repository';
import {
  InMemoryAccountRepository,
  InMemoryAuditLogRepository,
  InMemoryConsentRepository,
  InMemoryPatientRepository,
  InMemoryRefreshTokenRepository,
  InMemoryStore,
  InMemoryUserRepository,
} from './support/in-memory-store';

const PASSWORD = 'una-clave-bastante-larga';

interface AuthBody {
  accessToken: string;
}
interface PatientBody {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  status: string;
}
interface PageBody {
  items: PatientBody[];
  total: number;
  page: number;
  pageSize: number;
}
interface DetailBody extends PatientBody {
  consents: { type: string; version: string; recordedBy: string | null }[];
  consentStatus: {
    type: string;
    state: string;
    acceptedVersion: string | null;
  }[];
}
interface AuditBody {
  action: string;
  userName: string | null;
  metadata: { fields?: string[]; types?: string[] } | null;
}

describe('Pacientes y consentimiento (e2e)', () => {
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

  /** Crea una organización nueva y devuelve el token de su administrador. */
  async function newOrganization(): Promise<string> {
    counter += 1;
    const response = await request(http)
      .post('/api/auth/register')
      .send({
        organizationName: `Consulta ${counter}`,
        firstName: 'Ana',
        lastName: 'Admin',
        email: `admin${counter}@correo.cl`,
        password: PASSWORD,
      })
      .expect(201);
    return (response.body as AuthBody).accessToken;
  }

  /** Agrega un usuario con el rol indicado y devuelve su token. */
  async function newMember(
    adminToken: string,
    role: 'PROFESSIONAL' | 'SECRETARY',
  ): Promise<string> {
    counter += 1;
    const email = `${role.toLowerCase()}${counter}@correo.cl`;
    await request(http)
      .post('/api/users')
      .set(bearer(adminToken))
      .send({
        email,
        password: PASSWORD,
        firstName: role === 'PROFESSIONAL' ? 'Pablo' : 'Sofía',
        lastName: 'Equipo',
        role,
        profession: role === 'PROFESSIONAL' ? 'KINESIOLOGIST' : undefined,
      })
      .expect(201);
    const login = await request(http)
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return (login.body as AuthBody).accessToken;
  }

  const createPatient = (token: string, body: Record<string, unknown> = {}) =>
    request(http)
      .post('/api/patients')
      .set(bearer(token))
      .send({ firstName: 'Camila', lastName: 'Rojas', ...body });

  const getDetail = async (token: string, id: string) =>
    (
      await request(http)
        .get(`/api/patients/${id}`)
        .set(bearer(token))
        .expect(200)
    ).body as DetailBody;

  const getAudit = async (token: string, id: string) =>
    (
      await request(http)
        .get(`/api/patients/${id}/audit`)
        .set(bearer(token))
        .expect(200)
    ).body as AuditBody[];

  describe('crear, buscar y editar', () => {
    it('crea un paciente y lo encuentra buscando sin importar mayúsculas', async () => {
      const token = await newOrganization();
      const created = await createPatient(token, {
        email: 'CAMILA@correo.cl',
        phone: '+56 9 1234 5678',
        birthDate: '1990-05-21',
        reasonForVisit: 'Dolor lumbar',
      }).expect(201);
      const patient = created.body as PatientBody;

      expect(patient.email).toBe('camila@correo.cl');

      for (const search of ['cami', 'ROJAS', 'camila rojas', '1234']) {
        const found = await request(http)
          .get('/api/patients')
          .query({ search })
          .set(bearer(token))
          .expect(200);
        expect((found.body as PageBody).items.map((p) => p.id)).toEqual([
          patient.id,
        ]);
      }

      const none = await request(http)
        .get('/api/patients')
        .query({ search: 'inexistente' })
        .set(bearer(token))
        .expect(200);
      expect((none.body as PageBody).total).toBe(0);
    });

    it('pagina los resultados', async () => {
      const token = await newOrganization();
      for (const lastName of ['Alvarez', 'Benitez', 'Castro']) {
        await createPatient(token, { lastName }).expect(201);
      }

      const first = await request(http)
        .get('/api/patients')
        .query({ pageSize: 2, page: 1 })
        .set(bearer(token))
        .expect(200);
      const second = await request(http)
        .get('/api/patients')
        .query({ pageSize: 2, page: 2 })
        .set(bearer(token))
        .expect(200);

      expect((first.body as PageBody).items).toHaveLength(2);
      expect((first.body as PageBody).total).toBe(3);
      expect((second.body as PageBody).items.map((p) => p.lastName)).toEqual([
        'Castro',
      ]);
    });

    it('valida los datos', async () => {
      const token = await newOrganization();

      await createPatient(token, { email: 'no-es-correo' }).expect(400);
      await createPatient(token, { phone: 'abc' }).expect(400);
      await createPatient(token, { birthDate: '2999-01-01' }).expect(400);
      await createPatient(token, { birthDate: '2020-02-31' }).expect(400);
      await createPatient(token, { birthDate: '21/05/1990' }).expect(400);
      await createPatient(token, { firstName: '' }).expect(400);
      await createPatient(token, { campoDesconocido: 'x' }).expect(400);
      await request(http)
        .get('/api/patients')
        .query({ pageSize: 500 })
        .set(bearer(token))
        .expect(400);
    });

    it('edita datos, permite borrar datos opcionales y audita solo lo que cambió', async () => {
      const token = await newOrganization();
      const patient = (
        await createPatient(token, {
          email: 'camila@correo.cl',
          phone: '+56 9 1111 2222',
        }).expect(201)
      ).body as PatientBody;

      const updated = await request(http)
        .patch(`/api/patients/${patient.id}`)
        .set(bearer(token))
        .send({ phone: '+56 9 9999 8888', email: '' })
        .expect(200);
      expect((updated.body as PatientBody).phone).toBe('+56 9 9999 8888');
      expect((updated.body as PatientBody).email).toBeNull();

      // Enviar lo mismo no genera cambios ni eventos.
      await request(http)
        .patch(`/api/patients/${patient.id}`)
        .set(bearer(token))
        .send({ phone: '+56 9 9999 8888' })
        .expect(200);

      const updates = (await getAudit(token, patient.id)).filter(
        (e) => e.action === 'UPDATE',
      );
      expect(updates).toHaveLength(1);
      expect(updates[0].metadata?.fields?.slice().sort()).toEqual([
        'email',
        'phone',
      ]);
    });
  });

  describe('consentimiento informado', () => {
    it('registra los consentimientos aceptados al crear con la versión vigente', async () => {
      const token = await newOrganization();
      const patient = (
        await createPatient(token, { consents: ['INFORMED_TREATMENT'] }).expect(
          201,
        )
      ).body as PatientBody;

      const detail = await getDetail(token, patient.id);

      expect(detail.consents).toHaveLength(1);
      expect(detail.consents[0]).toMatchObject({
        type: 'INFORMED_TREATMENT',
        version: '1.0',
        recordedBy: 'Ana Admin',
      });
      expect(detail.consentStatus).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'INFORMED_TREATMENT',
            state: 'VALID',
            acceptedVersion: '1.0',
          }),
          expect.objectContaining({
            type: 'DATA_PROCESSING',
            state: 'MISSING',
            acceptedVersion: null,
          }),
        ]),
      );
    });

    it('registra un consentimiento después y el cliente no puede elegir la versión', async () => {
      const token = await newOrganization();
      const patient = (await createPatient(token).expect(201))
        .body as PatientBody;

      await request(http)
        .post(`/api/patients/${patient.id}/consents`)
        .set(bearer(token))
        .send({ type: 'DATA_PROCESSING', version: '0.1' })
        .expect(400);
      await request(http)
        .post(`/api/patients/${patient.id}/consents`)
        .set(bearer(token))
        .send({ type: 'INVENTADO' })
        .expect(400);
      await request(http)
        .post(`/api/patients/${patient.id}/consents`)
        .set(bearer(token))
        .send({ type: 'DATA_PROCESSING' })
        .expect(201);

      const detail = await getDetail(token, patient.id);
      expect(detail.consents[0].version).toBe('1.0');
      expect(
        detail.consentStatus.find((s) => s.type === 'DATA_PROCESSING')?.state,
      ).toBe('VALID');
    });

    it('expone los textos vigentes de los consentimientos', async () => {
      const token = await newOrganization();

      const response = await request(http)
        .get('/api/consent-templates')
        .set(bearer(token))
        .expect(200);

      expect(
        (response.body as { type: string; version: string }[])
          .map((t) => t.type)
          .sort(),
      ).toEqual(['DATA_PROCESSING', 'INFORMED_TREATMENT']);
    });
  });

  describe('archivar en lugar de borrar', () => {
    it('archiva y restaura; la secretaría no puede; un paciente archivado no se edita', async () => {
      const admin = await newOrganization();
      const professional = await newMember(admin, 'PROFESSIONAL');
      const secretary = await newMember(admin, 'SECRETARY');
      const patient = (await createPatient(secretary).expect(201))
        .body as PatientBody;

      await request(http)
        .post(`/api/patients/${patient.id}/archive`)
        .set(bearer(secretary))
        .expect(403);
      await request(http)
        .post(`/api/patients/${patient.id}/archive`)
        .set(bearer(professional))
        .expect(200);

      const active = await request(http)
        .get('/api/patients')
        .set(bearer(admin))
        .expect(200);
      const archived = await request(http)
        .get('/api/patients')
        .query({ status: 'ARCHIVED' })
        .set(bearer(admin))
        .expect(200);
      expect((active.body as PageBody).total).toBe(0);
      expect((archived.body as PageBody).items.map((p) => p.id)).toEqual([
        patient.id,
      ]);

      await request(http)
        .patch(`/api/patients/${patient.id}`)
        .set(bearer(admin))
        .send({ phone: '+56 9 1111 2222' })
        .expect(409);
      await request(http)
        .post(`/api/patients/${patient.id}/consents`)
        .set(bearer(admin))
        .send({ type: 'DATA_PROCESSING' })
        .expect(409);

      await request(http)
        .post(`/api/patients/${patient.id}/restore`)
        .set(bearer(professional))
        .expect(200);
      await request(http)
        .patch(`/api/patients/${patient.id}`)
        .set(bearer(admin))
        .send({ phone: '+56 9 1111 2222' })
        .expect(200);
    });
  });

  describe('auditoría', () => {
    it('registra quién creó, leyó y editó la ficha; solo el administrador la consulta', async () => {
      const admin = await newOrganization();
      const professional = await newMember(admin, 'PROFESSIONAL');
      const patient = (await createPatient(admin).expect(201))
        .body as PatientBody;

      await getDetail(professional, patient.id);
      await request(http)
        .patch(`/api/patients/${patient.id}`)
        .set(bearer(professional))
        .send({ reasonForVisit: 'Control' })
        .expect(200);

      const events = await getAudit(admin, patient.id);
      const summary = events.map((e) => `${e.action}:${e.userName}`);
      expect(summary).toEqual(
        expect.arrayContaining([
          'CREATE:Ana Admin',
          'READ:Pablo Equipo',
          'UPDATE:Pablo Equipo',
        ]),
      );

      await request(http)
        .get(`/api/patients/${patient.id}/audit`)
        .set(bearer(professional))
        .expect(403);
    });

    it('no guarda contenido clínico en la auditoría, solo nombres de campos', async () => {
      const token = await newOrganization();
      const patient = (await createPatient(token).expect(201))
        .body as PatientBody;
      await request(http)
        .patch(`/api/patients/${patient.id}`)
        .set(bearer(token))
        .send({ reasonForVisit: 'Texto clínico confidencial' })
        .expect(200);

      const events = await getAudit(token, patient.id);

      expect(JSON.stringify(events)).not.toContain('confidencial');
    });
  });

  describe('aislamiento entre organizaciones', () => {
    it('otra organización no ve, edita ni audita a los pacientes ajenos', async () => {
      const adminA = await newOrganization();
      const adminB = await newOrganization();
      const patientOfA = (
        await createPatient(adminA, {
          consents: ['INFORMED_TREATMENT'],
        }).expect(201)
      ).body as PatientBody;

      const listB = await request(http)
        .get('/api/patients')
        .set(bearer(adminB))
        .expect(200);
      expect((listB.body as PageBody).total).toBe(0);
      const searchB = await request(http)
        .get('/api/patients')
        .query({ search: 'camila', status: 'ALL' })
        .set(bearer(adminB))
        .expect(200);
      expect((searchB.body as PageBody).total).toBe(0);

      await request(http)
        .get(`/api/patients/${patientOfA.id}`)
        .set(bearer(adminB))
        .expect(404);
      await request(http)
        .patch(`/api/patients/${patientOfA.id}`)
        .set(bearer(adminB))
        .send({ phone: '+56 9 1111 2222' })
        .expect(404);
      await request(http)
        .post(`/api/patients/${patientOfA.id}/archive`)
        .set(bearer(adminB))
        .expect(404);
      await request(http)
        .post(`/api/patients/${patientOfA.id}/consents`)
        .set(bearer(adminB))
        .send({ type: 'DATA_PROCESSING' })
        .expect(404);
      await request(http)
        .get(`/api/patients/${patientOfA.id}/audit`)
        .set(bearer(adminB))
        .expect(404);

      // Y A sigue viendo su paciente intacto.
      expect((await getDetail(adminA, patientOfA.id)).status).toBe('ACTIVE');
    });

    it('exige estar autenticado', async () => {
      await request(http).get('/api/patients').expect(401);
      await request(http)
        .post('/api/patients')
        .send({ firstName: 'A', lastName: 'B' })
        .expect(401);
    });
  });
});
