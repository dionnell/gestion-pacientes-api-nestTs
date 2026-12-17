import { ConflictException, Injectable } from '@nestjs/common';
import type {
  ProfessionType,
  UserRole,
} from '../../../common/domain/user-role';
import { isUniqueViolation } from '../../../infrastructure/database/prisma-errors';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import type { Account } from '../domain/account';
import {
  AccountRepository,
  NewOrganizationAdmin,
} from '../domain/account.repository';

interface UserRow {
  id: string;
  organizationId: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  profession: ProfessionType | null;
  isActive: boolean;
  organization: { name: string };
}

function toAccount(row: UserRow): Account {
  return {
    id: row.id,
    organizationId: row.organizationId,
    organizationName: row.organization.name,
    email: row.email,
    passwordHash: row.passwordHash,
    firstName: row.firstName,
    lastName: row.lastName,
    role: row.role,
    profession: row.profession,
    isActive: row.isActive,
  };
}

@Injectable()
export class PrismaAccountRepository implements AccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<Account | null> {
    const row: UserRow | null = await this.prisma.user.findUnique({
      where: { email },
      include: { organization: true },
    });
    return row ? toAccount(row) : null;
  }

  async findById(id: string): Promise<Account | null> {
    const row: UserRow | null = await this.prisma.user.findUnique({
      where: { id },
      include: { organization: true },
    });
    return row ? toAccount(row) : null;
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
  }

  async createOrganizationWithAdmin(
    input: NewOrganizationAdmin,
  ): Promise<Account> {
    try {
      const organization = await this.prisma.organization.create({
        data: {
          name: input.organizationName,
          users: {
            create: {
              email: input.email,
              passwordHash: input.passwordHash,
              firstName: input.firstName,
              lastName: input.lastName,
              role: 'ADMIN',
              profession: input.profession,
            },
          },
        },
        include: { users: true },
      });

      const admin = organization.users[0] as Omit<UserRow, 'organization'>;
      return toAccount({ ...admin, organization: { name: organization.name } });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Ya existe una cuenta con ese correo');
      }
      throw error;
    }
  }
}
