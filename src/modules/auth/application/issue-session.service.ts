import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccessTokenService } from '../../../common/auth/access-token.service';
import { Env } from '../../../config/env.validation';
import type { Account } from '../domain/account';
import { generateOpaqueToken, hashOpaqueToken } from '../domain/opaque-token';
import { RefreshTokenRepository } from '../domain/refresh-token.repository';
import { Session, toSessionUser } from '../domain/session';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** Crea la sesión: access token (corto) + refresh token (largo, guardado hasheado). */
@Injectable()
export class IssueSessionService {
  constructor(
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async execute(account: Account): Promise<Session> {
    const accessToken = await this.accessTokens.sign({
      sub: account.id,
      org: account.organizationId,
      role: account.role,
      prof: account.profession,
    });

    const refreshToken = generateOpaqueToken();
    const ttlDays = this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });
    const refreshTokenExpiresAt = new Date(Date.now() + ttlDays * DAY_IN_MS);

    await this.refreshTokens.create({
      userId: account.id,
      tokenHash: hashOpaqueToken(refreshToken),
      expiresAt: refreshTokenExpiresAt,
    });

    return {
      accessToken,
      refreshToken,
      refreshTokenExpiresAt,
      user: toSessionUser(account),
    };
  }
}
