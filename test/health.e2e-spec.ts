import { Server } from 'http';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { DatabaseHealthPort } from '../src/modules/health/domain/database-health.port';

async function createApp(databaseUp: boolean): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(DatabaseHealthPort)
    .useValue({ isReachable: () => Promise.resolve(databaseUp) })
    .compile();

  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

describe('GET /api/health (e2e)', () => {
  it('responde 200 cuando la base de datos está disponible', async () => {
    const app = await createApp(true);

    const response = await request(app.getHttpServer() as Server)
      .get('/api/health')
      .expect(200);

    expect(response.body).toMatchObject({ status: 'ok', database: 'up' });
    await app.close();
  });

  it('responde 503 cuando la base de datos no responde', async () => {
    const app = await createApp(false);

    await request(app.getHttpServer() as Server)
      .get('/api/health')
      .expect(503);
    await app.close();
  });
});
