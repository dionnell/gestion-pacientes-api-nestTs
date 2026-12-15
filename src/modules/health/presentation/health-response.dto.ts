import { ApiProperty } from '@nestjs/swagger';
import type { DatabaseState, HealthStatus } from '../domain/health-status';

export class HealthResponseDto implements HealthStatus {
  @ApiProperty({ enum: ['ok', 'degraded'], example: 'ok' })
  status!: 'ok' | 'degraded';

  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  database!: DatabaseState;

  @ApiProperty({ example: '2026-12-14T21:00:00.000Z' })
  timestamp!: string;
}
