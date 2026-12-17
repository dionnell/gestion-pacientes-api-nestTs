import { Module } from '@nestjs/common';
import { AccountRepository } from './domain/account.repository';
import { PasswordResetTokenRepository } from './domain/password-reset-token.repository';
import { RefreshTokenRepository } from './domain/refresh-token.repository';
import { GetProfileUseCase } from './application/get-profile.use-case';
import { IssueSessionService } from './application/issue-session.service';
import { LoginUseCase } from './application/login.use-case';
import { LogoutUseCase } from './application/logout.use-case';
import { RefreshSessionUseCase } from './application/refresh-session.use-case';
import { RequestPasswordResetUseCase } from './application/request-password-reset.use-case';
import { ResetPasswordUseCase } from './application/reset-password.use-case';
import { RegisterOrganizationUseCase } from './application/register-organization.use-case';
import { PrismaAccountRepository } from './infrastructure/prisma-account.repository';
import { PrismaPasswordResetTokenRepository } from './infrastructure/prisma-password-reset-token.repository';
import { PrismaRefreshTokenRepository } from './infrastructure/prisma-refresh-token.repository';
import { AuthController } from './presentation/auth.controller';
import { RefreshCookieService } from './presentation/refresh-cookie.service';

@Module({
  controllers: [AuthController],
  providers: [
    IssueSessionService,
    RegisterOrganizationUseCase,
    LoginUseCase,
    RefreshSessionUseCase,
    LogoutUseCase,
    GetProfileUseCase,
    RequestPasswordResetUseCase,
    ResetPasswordUseCase,
    RefreshCookieService,
    { provide: AccountRepository, useClass: PrismaAccountRepository },
    { provide: RefreshTokenRepository, useClass: PrismaRefreshTokenRepository },
    {
      provide: PasswordResetTokenRepository,
      useClass: PrismaPasswordResetTokenRepository,
    },
  ],
})
export class AuthModule {}
