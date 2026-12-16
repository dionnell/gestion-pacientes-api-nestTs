import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher } from '../../../common/security/password-hasher';
import { AccountRepository } from '../domain/account.repository';
import type { Session } from '../domain/session';
import { IssueSessionService } from './issue-session.service';

// Hash válido de una contraseña inexistente: se compara cuando el correo no existe,
// para que responder tarde lo mismo y no revelar qué correos están registrados.
const PLACEHOLDER_HASH =
  '$2b$12$VYJbfC09etBrnsX5M9p7Y.q.z7NiR8svtSY.NGviHQAhegsan8nWa';

@Injectable()
export class LoginUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly issueSession: IssueSessionService,
  ) {}

  async execute(input: { email: string; password: string }): Promise<Session> {
    const account = await this.accounts.findByEmail(
      input.email.trim().toLowerCase(),
    );

    const passwordMatches = await this.passwordHasher.verify(
      input.password,
      account?.passwordHash ?? PLACEHOLDER_HASH,
    );

    if (!account || !passwordMatches || !account.isActive) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    return this.issueSession.execute(account);
  }
}
