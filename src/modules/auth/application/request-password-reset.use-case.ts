import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailSender } from '../../../common/email/email-sender';
import { Env } from '../../../config/env.validation';
import { AccountRepository } from '../domain/account.repository';
import { generateOpaqueToken, hashOpaqueToken } from '../domain/opaque-token';
import { PasswordResetTokenRepository } from '../domain/password-reset-token.repository';
import { buildPasswordResetEmail } from './password-reset-email';

const MINUTE_IN_MS = 60_000;
/** Mínimo entre dos solicitudes para la misma cuenta. */
const COOLDOWN_MS = MINUTE_IN_MS;

@Injectable()
export class RequestPasswordResetUseCase {
  private readonly logger = new Logger(RequestPasswordResetUseCase.name);

  constructor(
    private readonly accounts: AccountRepository,
    private readonly resetTokens: PasswordResetTokenRepository,
    private readonly email: EmailSender,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Siempre termina igual (exista o no la cuenta): quien llama no puede saber
   * qué correos están registrados. El envío no se espera para que el tiempo de
   * respuesta tampoco lo delate.
   */
  async execute(rawEmail: string): Promise<void> {
    const account = await this.accounts.findByEmail(
      rawEmail.trim().toLowerCase(),
    );
    if (!account || !account.isActive) return;

    const now = new Date();
    const since = new Date(now.getTime() - COOLDOWN_MS);
    if (await this.resetTokens.hasRecentRequest(account.id, since)) return;

    const ttlMinutes = this.config.get('PASSWORD_RESET_TTL_MINUTES', {
      infer: true,
    });
    const token = generateOpaqueToken();

    await this.resetTokens.invalidateAllForUser(account.id);
    await this.resetTokens.create({
      userId: account.id,
      tokenHash: hashOpaqueToken(token),
      expiresAt: new Date(now.getTime() + ttlMinutes * MINUTE_IN_MS),
    });

    // El token va en el fragmento (#): el navegador no lo envía al servidor.
    const baseUrl = this.config
      .get('FRONTEND_URL', { infer: true })
      .replace(/\/$/, '');
    const message = buildPasswordResetEmail({
      to: account.email,
      firstName: account.firstName,
      link: `${baseUrl}/reset-password#token=${token}`,
      ttlMinutes,
    });

    void this.email.send(message).catch((error: unknown) => {
      const reason =
        error instanceof Error ? error.message : 'error desconocido';
      this.logger.error(
        `No se pudo enviar el correo de recuperación: ${reason}`,
      );
    });
  }
}
