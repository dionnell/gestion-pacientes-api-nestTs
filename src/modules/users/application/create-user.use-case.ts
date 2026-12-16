import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type {
  ProfessionType,
  UserRole,
} from '../../../common/domain/user-role';
import { PasswordHasher } from '../../../common/security/password-hasher';
import type { OrganizationUser } from '../domain/organization-user';
import { UserRepository } from '../domain/user.repository';

export interface CreateUserInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  profession?: ProfessionType;
}

@Injectable()
export class CreateUserUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(
    organizationId: string,
    input: CreateUserInput,
  ): Promise<OrganizationUser> {
    this.assertProfessionMatchesRole(input);

    const email = input.email.trim().toLowerCase();
    if (await this.users.emailExists(email)) {
      throw new ConflictException('Ya existe una cuenta con ese correo');
    }

    return this.users.create(organizationId, {
      email,
      passwordHash: await this.passwordHasher.hash(input.password),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      role: input.role,
      profession: input.profession ?? null,
    });
  }

  private assertProfessionMatchesRole(input: CreateUserInput): void {
    if (input.role === 'PROFESSIONAL' && !input.profession) {
      throw new BadRequestException('Un profesional debe indicar su profesión');
    }
    if (input.role === 'SECRETARY' && input.profession) {
      throw new BadRequestException('La secretaría no tiene profesión');
    }
  }
}
