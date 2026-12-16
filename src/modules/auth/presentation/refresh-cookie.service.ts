import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import { Env } from '../../../config/env.validation';

export const REFRESH_COOKIE_NAME = 'refresh_token';
const REFRESH_COOKIE_PATH = '/api/auth';

/** El refresh token viaja en una cookie httpOnly: JavaScript del navegador no puede leerla. */
@Injectable()
export class RefreshCookieService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  set(response: Response, token: string, expiresAt: Date): void {
    response.cookie(REFRESH_COOKIE_NAME, token, {
      ...this.baseOptions(),
      expires: expiresAt,
    });
  }

  clear(response: Response): void {
    response.clearCookie(REFRESH_COOKIE_NAME, this.baseOptions());
  }

  private baseOptions(): CookieOptions {
    const sameSite = this.config.get('COOKIE_SAME_SITE', { infer: true });
    const isProduction =
      this.config.get('NODE_ENV', { infer: true }) === 'production';
    return {
      httpOnly: true,
      secure: isProduction || sameSite === 'none',
      sameSite,
      path: REFRESH_COOKIE_PATH,
    };
  }
}
