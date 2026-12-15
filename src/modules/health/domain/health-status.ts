export type DatabaseState = 'up' | 'down';

export interface HealthStatus {
  status: 'ok' | 'degraded';
  database: DatabaseState;
  timestamp: string;
}
