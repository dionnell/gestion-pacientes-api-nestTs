import { Injectable } from '@nestjs/common';
import { DatabaseHealthPort } from '../domain/database-health.port';
import { HealthStatus } from '../domain/health-status';

@Injectable()
export class CheckHealthUseCase {
  constructor(private readonly databaseHealth: DatabaseHealthPort) {}

  async execute(): Promise<HealthStatus> {
    const isDatabaseUp = await this.databaseHealth.isReachable();

    return {
      status: isDatabaseUp ? 'ok' : 'degraded',
      database: isDatabaseUp ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };
  }
}
