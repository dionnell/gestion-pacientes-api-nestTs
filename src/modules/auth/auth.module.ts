import { Module } from '@nestjs/common';
import { AccountRepository } from './domain/account.repository';
import { RefreshTokenRepository } from './domain/refresh-token.repository';
import { GetProfileUseCase } from './application/get-profile.use-case';
import { IssueSessionService } from './application/issue-session.service';
import { LoginUseCase } from './application/login.use-case';
import { LogoutUseCase } from './application/logout.use-case';
import { RefreshSessionUseCase } from './application/refresh-session.use-case';
import { RegisterOrganizationUseCase } from './application/register-organization.use-case';
import { PrismaAccountRepository } from './infrastructure/prisma-account.repository';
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
    RefreshCookieService,
    { provide: AccountRepository, useClass: PrismaAccountRepository },
    { provide: RefreshTokenRepository, useClass: PrismaRefreshTokenRepository },
  ],
})
export class AuthModule {}
