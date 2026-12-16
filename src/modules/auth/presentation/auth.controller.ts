import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { CurrentUser } from '../../../common/auth/decorators/current-user.decorator';
import { Public } from '../../../common/auth/decorators/public.decorator';
import { GetProfileUseCase } from '../application/get-profile.use-case';
import { LoginUseCase } from '../application/login.use-case';
import { LogoutUseCase } from '../application/logout.use-case';
import { RefreshSessionUseCase } from '../application/refresh-session.use-case';
import { RegisterOrganizationUseCase } from '../application/register-organization.use-case';
import type { Session } from '../domain/session';
import {
  AuthResponseDto,
  SessionUserDto,
  toAuthResponse,
} from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import {
  REFRESH_COOKIE_NAME,
  RefreshCookieService,
} from './refresh-cookie.service';

const ONE_MINUTE = 60_000;

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registerOrganization: RegisterOrganizationUseCase,
    private readonly login: LoginUseCase,
    private readonly refreshSession: RefreshSessionUseCase,
    private readonly logout: LogoutUseCase,
    private readonly getProfile: GetProfileUseCase,
    private readonly cookie: RefreshCookieService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: ONE_MINUTE } })
  @Post('register')
  @ApiOperation({ summary: 'Crea una organización y su administrador' })
  @ApiCreatedResponse({ type: AuthResponseDto })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    return this.respondWithSession(
      response,
      await this.registerOrganization.execute(dto),
    );
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: ONE_MINUTE } })
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Inicia sesión' })
  @ApiOkResponse({ type: AuthResponseDto })
  async signIn(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    return this.respondWithSession(response, await this.login.execute(dto));
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: ONE_MINUTE } })
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Renueva la sesión usando la cookie de refresh' })
  @ApiOkResponse({ type: AuthResponseDto })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const token = this.readRefreshToken(request);
    try {
      return this.respondWithSession(
        response,
        await this.refreshSession.execute(token),
      );
    } catch (error) {
      this.cookie.clear(response);
      throw error;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cierra la sesión' })
  async signOut(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.logout.execute(this.readRefreshToken(request));
    this.cookie.clear(response);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Usuario y organización de la sesión actual' })
  @ApiOkResponse({ type: SessionUserDto })
  me(@CurrentUser() user: AuthenticatedUser): Promise<SessionUserDto> {
    return this.getProfile.execute(user.id);
  }

  private respondWithSession(
    response: Response,
    session: Session,
  ): AuthResponseDto {
    this.cookie.set(
      response,
      session.refreshToken,
      session.refreshTokenExpiresAt,
    );
    return toAuthResponse(session);
  }

  private readRefreshToken(request: Request): string | undefined {
    const cookies = request.cookies as Record<string, string> | undefined;
    return cookies?.[REFRESH_COOKIE_NAME];
  }
}
