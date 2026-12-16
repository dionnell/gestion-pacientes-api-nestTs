import { Server } from 'http';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AccountRepository } from '../src/modules/auth/domain/account.repository';
import { RefreshTokenRepository } from '../src/modules/auth/domain/refresh-token.repository';
import { UserRepository } from '../src/modules/users/domain/user.repository';
import {
  InMemoryAccountRepository,
  InMemoryRefreshTokenRepository,
  InMemoryStore,
  InMemoryUserRepository,
} from './support/in-memory-store';

const PASSWORD = 'una-clave-bastante-larga';

interface AuthBody {
  accessToken: string;
  user: {
    id: string;
    role: string;
    organization: { id: string; name: string };
  };
}

describe('Autenticación, roles y aislamiento entre organizaciones (e2e)', () => {
  let app: INestApplication;
  let http: Server;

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
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await app.close();
  });

  const register = (email: string, organizationName: string) =>
    request(http).post('/api/auth/register').send({
      organizationName,
      firstName: 'Ana',
      lastName: 'Pérez',
      email,
      password: PASSWORD,
      profession: 'KINESIOLOGIST',
    });

  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  const refreshCookie = (response: request.Response): string => {
    const header = response.headers['set-cookie'] as unknown as
      string[] | undefined;
    const cookie = header?.find((c) => c.startsWith('refresh_token='));
    if (!cookie) throw new Error('La respuesta no trae la cookie de refresh');
    return cookie.split(';')[0];
  };

  describe('registro e inicio de sesión', () => {
    it('registra una organización, entrega access token y una cookie httpOnly', async () => {
      const response = await register(
        'registro@correo.cl',
        'Consulta Uno',
      ).expect(201);
      const body = response.body as AuthBody;

      expect(body.accessToken).toEqual(expect.any(String));
      expect(body.user.role).toBe('ADMIN');
      expect(body.user.organization.name).toBe('Consulta Uno');
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
      const setCookie = (
        response.headers['set-cookie'] as unknown as string[]
      ).join(';');
      expect(setCookie).toContain('HttpOnly');
    });

    it('rechaza un correo ya registrado', async () => {
      await register('duplicado@correo.cl', 'Consulta Dup').expect(201);
      await register('duplicado@correo.cl', 'Otra Consulta').expect(409);
    });

    it('rechaza contraseñas cortas', async () => {
      await request(http)
        .post('/api/auth/register')
        .send({
          organizationName: 'X',
          firstName: 'A',
          lastName: 'B',
          email: 'corta@correo.cl',
          password: 'corta',
        })
        .expect(400);
    });

    it('login: credenciales incorrectas -> 401, correctas -> 200', async () => {
      await register('login@correo.cl', 'Consulta Login').expect(201);

      await request(http)
        .post('/api/auth/login')
        .send({ email: 'login@correo.cl', password: 'incorrecta-incorrecta' })
        .expect(401);
      await request(http)
        .post('/api/auth/login')
        .send({ email: 'nadie@correo.cl', password: PASSWORD })
        .expect(401);
      await request(http)
        .post('/api/auth/login')
        .send({ email: 'LOGIN@correo.cl', password: PASSWORD })
        .expect(200);
    });

    it('las rutas privadas exigen access token', async () => {
      await request(http).get('/api/users').expect(401);
      await request(http).get('/api/auth/me').expect(401);
      await request(http)
        .get('/api/users')
        .set(bearer('token.invalido.xyz'))
        .expect(401);
    });

    it('GET /auth/me devuelve el usuario de la sesión', async () => {
      const registered = await register('me@correo.cl', 'Consulta Me').expect(
        201,
      );
      const auth = registered.body as AuthBody;

      const me = await request(http)
        .get('/api/auth/me')
        .set(bearer(auth.accessToken))
        .expect(200);

      expect((me.body as AuthBody['user']).id).toBe(auth.user.id);
    });
  });

  describe('sesión: refresh y logout', () => {
    it('rota el refresh token y detecta su reutilización', async () => {
      const registered = await register(
        'refresh@correo.cl',
        'Consulta Refresh',
      ).expect(201);
      const first = refreshCookie(registered);

      const renewed = await request(http)
        .post('/api/auth/refresh')
        .set('Cookie', first)
        .expect(200);
      const second = refreshCookie(renewed);
      expect(second).not.toBe(first);

      // Reutilizar el token viejo: se rechaza y se cierran todas las sesiones.
      await request(http)
        .post('/api/auth/refresh')
        .set('Cookie', first)
        .expect(401);
      await request(http)
        .post('/api/auth/refresh')
        .set('Cookie', second)
        .expect(401);
    });

    it('refresh sin cookie -> 401', async () => {
      await request(http).post('/api/auth/refresh').expect(401);
    });

    it('logout invalida el refresh token', async () => {
      const registered = await register(
        'logout@correo.cl',
        'Consulta Logout',
      ).expect(201);
      const cookie = refreshCookie(registered);

      await request(http)
        .post('/api/auth/logout')
        .set('Cookie', cookie)
        .expect(204);
      await request(http)
        .post('/api/auth/refresh')
        .set('Cookie', cookie)
        .expect(401);
    });
  });

  describe('roles', () => {
    it('solo el administrador gestiona usuarios; profesional y secretaría reciben 403', async () => {
      const admin = (
        await register('roles-admin@correo.cl', 'Consulta Roles').expect(201)
      ).body as AuthBody;

      for (const [email, role, profession] of [
        ['pro@correo.cl', 'PROFESSIONAL', 'PSYCHOLOGIST'],
        ['sec@correo.cl', 'SECRETARY', undefined],
      ] as const) {
        await request(http)
          .post('/api/users')
          .set(bearer(admin.accessToken))
          .send({
            email,
            password: PASSWORD,
            firstName: 'Equipo',
            lastName: role,
            role,
            profession,
          })
          .expect(201);

        const login = await request(http)
          .post('/api/auth/login')
          .send({ email, password: PASSWORD })
          .expect(200);
        const token = (login.body as AuthBody).accessToken;

        await request(http).get('/api/users').set(bearer(token)).expect(403);
        await request(http)
          .post('/api/users')
          .set(bearer(token))
          .send({})
          .expect(403);
      }
    });

    it('un profesional debe indicar su profesión y la secretaría no puede tenerla', async () => {
      const admin = (
        await register('reglas@correo.cl', 'Consulta Reglas').expect(201)
      ).body as AuthBody;
      const base = { password: PASSWORD, firstName: 'A', lastName: 'B' };

      await request(http)
        .post('/api/users')
        .set(bearer(admin.accessToken))
        .send({ ...base, email: 'p1@correo.cl', role: 'PROFESSIONAL' })
        .expect(400);
      await request(http)
        .post('/api/users')
        .set(bearer(admin.accessToken))
        .send({
          ...base,
          email: 's1@correo.cl',
          role: 'SECRETARY',
          profession: 'KINESIOLOGIST',
        })
        .expect(400);
    });

    it('un usuario desactivado no puede iniciar sesión; reactivarlo lo permite', async () => {
      const admin = (
        await register('activo@correo.cl', 'Consulta Activo').expect(201)
      ).body as AuthBody;
      const created = await request(http)
        .post('/api/users')
        .set(bearer(admin.accessToken))
        .send({
          email: 'baja@correo.cl',
          password: PASSWORD,
          firstName: 'B',
          lastName: 'Aja',
          role: 'SECRETARY',
        })
        .expect(201);
      const userId = (created.body as { id: string }).id;

      await request(http)
        .patch(`/api/users/${userId}/deactivate`)
        .set(bearer(admin.accessToken))
        .expect(200);
      await request(http)
        .post('/api/auth/login')
        .send({ email: 'baja@correo.cl', password: PASSWORD })
        .expect(401);

      await request(http)
        .patch(`/api/users/${userId}/activate`)
        .set(bearer(admin.accessToken))
        .expect(200);
      await request(http)
        .post('/api/auth/login')
        .send({ email: 'baja@correo.cl', password: PASSWORD })
        .expect(200);
    });

    it('un administrador no puede desactivarse a sí mismo', async () => {
      const admin = (await register('yo@correo.cl', 'Consulta Yo').expect(201))
        .body as AuthBody;

      await request(http)
        .patch(`/api/users/${admin.user.id}/deactivate`)
        .set(bearer(admin.accessToken))
        .expect(400);
    });
  });

  describe('aislamiento entre organizaciones', () => {
    it('dos organizaciones no ven nada una de la otra', async () => {
      const adminA = (
        await register('aislada-a@correo.cl', 'Organización A').expect(201)
      ).body as AuthBody;
      const adminB = (
        await register('aislada-b@correo.cl', 'Organización B').expect(201)
      ).body as AuthBody;

      const created = await request(http)
        .post('/api/users')
        .set(bearer(adminA.accessToken))
        .send({
          email: 'solo-a@correo.cl',
          password: PASSWORD,
          firstName: 'Solo',
          lastName: 'A',
          role: 'SECRETARY',
        })
        .expect(201);
      const userOfA = (created.body as { id: string }).id;

      const listA = await request(http)
        .get('/api/users')
        .set(bearer(adminA.accessToken))
        .expect(200);
      const listB = await request(http)
        .get('/api/users')
        .set(bearer(adminB.accessToken))
        .expect(200);

      const emailsA = (listA.body as { email: string }[]).map((u) => u.email);
      const emailsB = (listB.body as { email: string }[]).map((u) => u.email);
      expect(emailsA).toEqual(
        expect.arrayContaining(['aislada-a@correo.cl', 'solo-a@correo.cl']),
      );
      expect(emailsB).toEqual(['aislada-b@correo.cl']);

      // B tampoco puede modificar a un usuario de A: para B ese usuario no existe.
      await request(http)
        .patch(`/api/users/${userOfA}/deactivate`)
        .set(bearer(adminB.accessToken))
        .expect(404);
    });
  });
});
