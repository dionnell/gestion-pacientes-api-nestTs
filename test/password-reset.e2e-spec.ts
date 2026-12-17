import { Server } from 'http';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { EmailSender } from '../src/common/email/email-sender';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AccountRepository } from '../src/modules/auth/domain/account.repository';
import { PasswordResetTokenRepository } from '../src/modules/auth/domain/password-reset-token.repository';
import { RefreshTokenRepository } from '../src/modules/auth/domain/refresh-token.repository';
import { UserRepository } from '../src/modules/users/domain/user.repository';
import {
  InMemoryAccountRepository,
  InMemoryEmailSender,
  InMemoryPasswordResetTokenRepository,
  InMemoryRefreshTokenRepository,
  InMemoryStore,
  InMemoryUserRepository,
} from './support/in-memory-store';

const OLD_PASSWORD = 'contrasena-antigua-larga';
const NEW_PASSWORD = 'contrasena-nueva-larga';

describe('Recuperación de contraseña (e2e)', () => {
  let app: INestApplication;
  let http: Server;
  let store: InMemoryStore;
  let counter = 0;

  beforeAll(async () => {
    store = new InMemoryStore();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(AccountRepository)
      .useValue(new InMemoryAccountRepository(store))
      .overrideProvider(RefreshTokenRepository)
      .useValue(new InMemoryRefreshTokenRepository(store))
      .overrideProvider(UserRepository)
      .useValue(new InMemoryUserRepository(store))
      .overrideProvider(PasswordResetTokenRepository)
      .useValue(new InMemoryPasswordResetTokenRepository(store))
      .overrideProvider(EmailSender)
      .useValue(new InMemoryEmailSender(store))
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await app.close();
  });

  /** Registra una cuenta nueva y devuelve su correo y la cookie de sesión. */
  async function newAccount(): Promise<{ email: string; cookie: string }> {
    counter += 1;
    const email = `recupera${counter}@correo.cl`;
    const response = await request(http)
      .post('/api/auth/register')
      .send({
        organizationName: `Consulta ${counter}`,
        firstName: 'Ana',
        lastName: 'Pérez',
        email,
        password: OLD_PASSWORD,
      })
      .expect(201);
    const cookies = response.headers['set-cookie'] as unknown as string[];
    return { email, cookie: cookies[0].split(';')[0] };
  }

  const forgot = (email: string) =>
    request(http).post('/api/auth/forgot-password').send({ email });

  const emailsTo = (email: string) =>
    store.sentEmails.filter((message) => message.to === email);

  const tokenFrom = (email: string): string => {
    const message = emailsTo(email).at(-1);
    const match = /#token=(\S+)/.exec(message?.text ?? '');
    if (!match) throw new Error('El correo no trae un enlace con token');
    return match[1];
  };

  const reset = (token: string, password: string) =>
    request(http).post('/api/auth/reset-password').send({ token, password });

  const login = (email: string, password: string) =>
    request(http).post('/api/auth/login').send({ email, password });

  it('envía un correo con enlace a la cuenta que lo pidió', async () => {
    const { email } = await newAccount();

    await forgot(email).expect(204);

    const messages = emailsTo(email);
    expect(messages).toHaveLength(1);
    expect(messages[0].subject).toBe('Restablece tu contraseña');
    expect(messages[0].text).toContain(
      'http://localhost:5173/reset-password#token=',
    );
    expect(messages[0].html).toContain('Restablecer contraseña');
  });

  it('responde igual si el correo no existe y no envía nada (no revela cuentas)', async () => {
    const before = store.sentEmails.length;

    const unknown = await forgot('nadie@correo.cl').expect(204);

    expect(unknown.text).toBe('');
    expect(store.sentEmails).toHaveLength(before);
    await request(http)
      .post('/api/auth/forgot-password')
      .send({ email: 'no-es-correo' })
      .expect(400);
  });

  it('no guarda el token en claro: solo su hash', async () => {
    const { email } = await newAccount();
    await forgot(email).expect(204);

    const token = tokenFrom(email);

    expect(store.passwordResetTokens.some((t) => t.tokenHash === token)).toBe(
      false,
    );
    expect(JSON.stringify(store.passwordResetTokens)).not.toContain(token);
  });

  it('limita las solicitudes seguidas de la misma cuenta a un solo correo', async () => {
    const { email } = await newAccount();

    await forgot(email).expect(204);
    await forgot(email).expect(204);
    await forgot(email).expect(204);

    expect(emailsTo(email)).toHaveLength(1);
  });

  it('un enlace nuevo deja sin efecto al anterior', async () => {
    const { email } = await newAccount();
    await forgot(email).expect(204);
    const firstToken = tokenFrom(email);

    // Pasa el tiempo mínimo entre solicitudes.
    for (const token of store.passwordResetTokens) {
      token.createdAt = new Date(Date.now() - 5 * 60_000);
    }
    await forgot(email).expect(204);
    const secondToken = tokenFrom(email);

    expect(secondToken).not.toBe(firstToken);
    await reset(firstToken, NEW_PASSWORD).expect(400);
    await reset(secondToken, NEW_PASSWORD).expect(204);
  });

  it('cambia la contraseña, cierra las sesiones abiertas y el enlace no se reutiliza', async () => {
    const { email, cookie } = await newAccount();
    await forgot(email).expect(204);
    const token = tokenFrom(email);

    await reset(token, NEW_PASSWORD).expect(204);

    await login(email, OLD_PASSWORD).expect(401);
    await login(email, NEW_PASSWORD).expect(200);
    // La sesión que ya estaba abierta dejó de servir.
    await request(http)
      .post('/api/auth/refresh')
      .set('Cookie', cookie)
      .expect(401);
    // Un enlace se usa una sola vez.
    await reset(token, 'otra-contrasena-larga').expect(400);
    await login(email, NEW_PASSWORD).expect(200);
  });

  it('rechaza enlaces inválidos o vencidos', async () => {
    const { email } = await newAccount();
    await forgot(email).expect(204);
    const token = tokenFrom(email);

    await reset('x'.repeat(43), NEW_PASSWORD).expect(400);

    for (const stored of store.passwordResetTokens) {
      stored.expiresAt = new Date(Date.now() - 1000);
    }
    const expired = await reset(token, NEW_PASSWORD).expect(400);
    expect((expired.body as { message: string }).message).toBe(
      'El enlace no es válido o ya expiró',
    );
    await login(email, OLD_PASSWORD).expect(200);
  });

  it('una contraseña débil no gasta el enlace', async () => {
    const { email } = await newAccount();
    await forgot(email).expect(204);
    const token = tokenFrom(email);

    await reset(token, 'corta').expect(400);

    await reset(token, NEW_PASSWORD).expect(204);
  });

  it('una cuenta desactivada no recibe enlaces', async () => {
    const { email } = await newAccount();
    const user = store.users.find((u) => u.email === email);
    if (user) user.isActive = false;

    await forgot(email).expect(204);

    expect(emailsTo(email)).toHaveLength(0);
  });
});
