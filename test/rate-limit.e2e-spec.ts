import { Server } from 'http';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

describe('Límite de peticiones en el login (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    // Se activa el límite para este archivo y recién entonces se carga la app.
    process.env.DISABLE_RATE_LIMIT = 'false';
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { AppModule } =
      require('../src/app.module') as typeof import('../src/app.module');
    const { configureApp } =
      require('../src/app.setup') as typeof import('../src/app.setup');
    const { PrismaService } =
      require('../src/infrastructure/database/prisma.service') as typeof import('../src/infrastructure/database/prisma.service');
    const { AccountRepository } =
      require('../src/modules/auth/domain/account.repository') as typeof import('../src/modules/auth/domain/account.repository');
    /* eslint-enable @typescript-eslint/no-require-imports */

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(AccountRepository)
      .useValue({ findByEmail: () => Promise.resolve(null) })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('bloquea con 429 después de 3 solicitudes de recuperación por minuto', async () => {
    const attempt = () =>
      request(app.getHttpServer() as Server)
        .post('/api/auth/forgot-password')
        .send({ email: 'alguien@correo.cl' });

    for (let i = 0; i < 3; i++) {
      await attempt().expect(204);
    }
    await attempt().expect(429);
  });

  it('bloquea con 429 después de 10 intentos por minuto', async () => {
    const attempt = () =>
      request(app.getHttpServer() as Server)
        .post('/api/auth/login')
        .send({ email: 'alguien@correo.cl', password: 'cualquier-clave' });

    for (let i = 0; i < 10; i++) {
      await attempt().expect(401);
    }
    await attempt().expect(429);
  });
});
