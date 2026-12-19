import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { JwtAuthGuard } from './common/auth/guards/jwt-auth.guard';
import { RolesGuard } from './common/auth/guards/roles.guard';
import { ClockModule } from './common/time/clock';
import { EmailModule } from './common/email/email.module';
import { SecurityModule } from './common/security/security.module';
import { Env, validateEnv } from './config/env.validation';
import { PrismaModule } from './infrastructure/database/prisma.module';
import { AgendaModule } from './modules/agenda/agenda.module';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { PatientsModule } from './modules/patients/patients.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        throttlers: [{ ttl: 60_000, limit: 100 }],
        skipIf: () =>
          config.get('DISABLE_RATE_LIMIT', { infer: true }) === 'true',
      }),
    }),
    PrismaModule,
    SecurityModule,
    EmailModule,
    ClockModule,
    HealthModule,
    AuthModule,
    UsersModule,
    PatientsModule,
    AgendaModule,
  ],
  providers: [
    // Orden importante: límite de peticiones -> autenticación -> roles.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
