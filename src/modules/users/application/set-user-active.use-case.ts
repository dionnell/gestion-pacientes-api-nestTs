import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { OrganizationUser } from '../domain/organization-user';
import { UserRepository } from '../domain/user.repository';

/** Activa o desactiva a un usuario de la organización del administrador. */
@Injectable()
export class SetUserActiveUseCase {
  constructor(private readonly users: UserRepository) {}

  async execute(input: {
    organizationId: string;
    actorId: string;
    userId: string;
    isActive: boolean;
  }): Promise<OrganizationUser> {
    if (!input.isActive && input.userId === input.actorId) {
      throw new BadRequestException('No puedes desactivar tu propia cuenta');
    }

    const user = await this.users.setActive(
      input.organizationId,
      input.userId,
      input.isActive,
    );
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return user;
  }
}
