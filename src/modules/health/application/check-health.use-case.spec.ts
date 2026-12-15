import { DatabaseHealthPort } from '../domain/database-health.port';
import { CheckHealthUseCase } from './check-health.use-case';

class FakeDatabaseHealth extends DatabaseHealthPort {
  constructor(private readonly reachable: boolean) {
    super();
  }

  isReachable(): Promise<boolean> {
    return Promise.resolve(this.reachable);
  }
}

describe('CheckHealthUseCase', () => {
  it('reporta "ok" cuando la base de datos responde', async () => {
    const useCase = new CheckHealthUseCase(new FakeDatabaseHealth(true));

    const result = await useCase.execute();

    expect(result.status).toBe('ok');
    expect(result.database).toBe('up');
  });

  it('reporta "degraded" cuando la base de datos no responde', async () => {
    const useCase = new CheckHealthUseCase(new FakeDatabaseHealth(false));

    const result = await useCase.execute();

    expect(result.status).toBe('degraded');
    expect(result.database).toBe('down');
  });
});
