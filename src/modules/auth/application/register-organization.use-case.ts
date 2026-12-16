import { ConflictException, Injectable } from '@nestjs/common';
import { PasswordHasher } from '../../../common/security/password-hasher';
import type { ProfessionType } from '../../../common/domain/user-role';
import { AccountRepository } from '../domain/account.repository';
import type { Session } from '../domain/session';
import { IssueSessionService } from './issue-session.service';

export interface RegisterOrganizationInput {
  organizationName: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  profession?: ProfessionType;
}

/** Crea una organización (consulta o centro) con su primer administrador. */
@Injectable()
export class RegisterOrganizationUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly issueSession: IssueSessionService,
  ) {}

  async execute(input: RegisterOrganizationInput): Promise<Session> {
    const email = input.email.trim().toLowerCase();

    if (await this.accounts.findByEmail(email)) {
      throw new ConflictException('Ya existe una cuenta con ese correo');
    }

    const account = await this.accounts.createOrganizationWithAdmin({
      organizationName: input.organizationName.trim(),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email,
      passwordHash: await this.passwordHasher.hash(input.password),
      profession: input.profession ?? null,
    });

    return this.issueSession.execute(account);
  }
}
