import { Injectable } from '@nestjs/common';
import { hashOpaqueToken } from '../domain/opaque-token';
import { RefreshTokenRepository } from '../domain/refresh-token.repository';

@Injectable()
export class LogoutUseCase {
  constructor(private readonly refreshTokens: RefreshTokenRepository) {}

  async execute(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;

    const stored = await this.refreshTokens.findByHash(
      hashOpaqueToken(refreshToken),
    );
    if (stored && !stored.revokedAt) {
      await this.refreshTokens.revoke(stored.id);
    }
  }
}
