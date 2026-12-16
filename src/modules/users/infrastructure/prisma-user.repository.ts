import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import type { OrganizationUser } from '../domain/organization-user';
import { NewUser, UserRepository } from '../domain/user.repository';

const USER_FIELDS = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  profession: true,
  isActive: true,
  createdAt: true,
} as const;

@Injectable()
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listByOrganization(
    organizationId: string,
  ): Promise<OrganizationUser[]> {
    const rows: OrganizationUser[] = await this.prisma
      .forTenant(organizationId)
      .user.findMany({
        select: USER_FIELDS,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      });
    return rows;
  }

  async create(
    organizationId: string,
    data: NewUser,
  ): Promise<OrganizationUser> {
    const row: OrganizationUser = await this.prisma
      .forTenant(organizationId)
      .user.create({ data: { ...data, organizationId }, select: USER_FIELDS });
    return row;
  }

  async setActive(
    organizationId: string,
    userId: string,
    isActive: boolean,
  ): Promise<OrganizationUser | null> {
    const tenant = this.prisma.forTenant(organizationId);
    const { count } = await tenant.user.updateMany({
      where: { id: userId },
      data: { isActive },
    });
    if (count === 0) return null;

    const row: OrganizationUser | null = await tenant.user.findFirst({
      where: { id: userId },
      select: USER_FIELDS,
    });
    return row;
  }

  async emailExists(email: string): Promise<boolean> {
    const count: number = await this.prisma.user.count({ where: { email } });
    return count > 0;
  }
}
