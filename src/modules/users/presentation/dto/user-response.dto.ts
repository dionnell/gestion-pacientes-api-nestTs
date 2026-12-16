import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PROFESSION_TYPES,
  USER_ROLES,
  type ProfessionType,
  type UserRole,
} from '../../../../common/domain/user-role';
import type { OrganizationUser } from '../../domain/organization-user';

export class UserResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
  @ApiProperty({ enum: USER_ROLES }) role!: UserRole;
  @ApiPropertyOptional({ enum: PROFESSION_TYPES, nullable: true })
  profession!: ProfessionType | null;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() createdAt!: string;
}

export function toUserResponse(user: OrganizationUser): UserResponseDto {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    profession: user.profession,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}
