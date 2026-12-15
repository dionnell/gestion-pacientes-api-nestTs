import { Module } from '@nestjs/common';
import { CheckHealthUseCase } from './application/check-health.use-case';
import { DatabaseHealthPort } from './domain/database-health.port';
import { PrismaDatabaseHealthAdapter } from './infrastructure/prisma-database-health.adapter';
import { HealthController } from './presentation/health.controller';

@Module({
  controllers: [HealthController],
  providers: [
    CheckHealthUseCase,
    { provide: DatabaseHealthPort, useClass: PrismaDatabaseHealthAdapter },
  ],
})
export class HealthModule {}
