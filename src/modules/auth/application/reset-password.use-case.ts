import { BadRequestException, Injectable } from '@nestjs/common';
import { PasswordHasher } from '../../../common/security/password-hasher';
import { AccountRepository } from '../domain/account.repository';
import { hashOpaqueToken } from '../domain/opaque-token';
import { PasswordResetTokenRepository } from '../domain/password-reset-token.repository';
import { RefreshTokenRepository } from '../domain/refresh-token.repository';

const INVALID_LINK = 'El enlace no es válido o ya expiró';

@Injectable()
export class ResetPasswordUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly resetTokens: PasswordResetTokenRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(input: { token: string; password: string }): Promise<void> {
    const claimed = await this.resetTokens.claim(
      hashOpaqueToken(input.token),
      new Date(),
    );
    if (!claimed) throw new BadRequestException(INVALID_LINK);

    const account = await this.accounts.findById(claimed.userId);
    if (!account?.isActive) throw new BadRequestException(INVALID_LINK);

    await this.accounts.updatePasswordHash(
      account.id,
      await this.passwordHasher.hash(input.password),
    );

    // Por seguridad se cierran todas las sesiones abiertas y se anulan otros enlaces.
    await this.refreshTokens.revokeAllForUser(account.id);
    await this.resetTokens.invalidateAllForUser(account.id);
  }
}
