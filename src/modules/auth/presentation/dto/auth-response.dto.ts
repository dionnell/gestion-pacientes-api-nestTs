import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PROFESSION_TYPES,
  USER_ROLES,
  type ProfessionType,
  type UserRole,
} from '../../../../common/domain/user-role';
import type { Session, SessionUser } from '../../domain/session';

class OrganizationDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class SessionUserDto implements SessionUser {
  @ApiProperty() id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: USER_ROLES }) role!: UserRole;
  @ApiPropertyOptional({ enum: PROFESSION_TYPES, nullable: true })
  profession!: ProfessionType | null;
  @ApiProperty({ type: OrganizationDto }) organization!: OrganizationDto;
}

export class AuthResponseDto {
  @ApiProperty({ description: 'Access token (JWT) de corta duración' })
  accessToken!: string;

  @ApiProperty({ type: SessionUserDto })
  user!: SessionUserDto;
}

export function toAuthResponse(session: Session): AuthResponseDto {
  return { accessToken: session.accessToken, user: session.user };
}
