import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AccountRepository } from '../domain/account.repository';
import { hashOpaqueToken } from '../domain/opaque-token';
import { RefreshTokenRepository } from '../domain/refresh-token.repository';
import type { Session } from '../domain/session';
import { IssueSessionService } from './issue-session.service';

/**
 * Renueva la sesión con rotación: cada refresh token se usa una sola vez.
 * Si alguien reutiliza uno ya usado (posible robo), se cierran todas las sesiones del usuario.
 */
@Injectable()
export class RefreshSessionUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly issueSession: IssueSessionService,
  ) {}

  async execute(refreshToken: string | undefined): Promise<Session> {
    if (!refreshToken) throw new UnauthorizedException();

    const stored = await this.refreshTokens.findByHash(
      hashOpaqueToken(refreshToken),
    );
    if (!stored) throw new UnauthorizedException();

    if (stored.revokedAt) {
      await this.refreshTokens.revokeAllForUser(stored.userId);
      throw new UnauthorizedException();
    }
    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException();
    }

    const account = await this.accounts.findById(stored.userId);
    if (!account || !account.isActive) throw new UnauthorizedException();

    await this.refreshTokens.revoke(stored.id);
    return this.issueSession.execute(account);
  }
}
