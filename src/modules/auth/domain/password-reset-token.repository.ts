export abstract class PasswordResetTokenRepository {
  abstract create(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;

  /** ¿El usuario ya pidió un enlace desde `since`? (evita llenar su bandeja de correos) */
  abstract hasRecentRequest(userId: string, since: Date): Promise<boolean>;

  /** Deja sin efecto los enlaces pendientes del usuario. */
  abstract invalidateAllForUser(userId: string): Promise<void>;

  /**
   * Usa el token: solo funciona si existe, no se usó y no venció.
   * Es atómico: dos intentos simultáneos con el mismo token no pueden ganar ambos.
   */
  abstract claim(
    tokenHash: string,
    now: Date,
  ): Promise<{ userId: string } | null>;
}
