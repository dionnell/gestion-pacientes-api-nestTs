import { Injectable } from '@nestjs/common';
import type { OrganizationUser } from '../domain/organization-user';
import { UserRepository } from '../domain/user.repository';

@Injectable()
export class ListUsersUseCase {
  constructor(private readonly users: UserRepository) {}

  execute(organizationId: string): Promise<OrganizationUser[]> {
    return this.users.listByOrganization(organizationId);
  }
}
