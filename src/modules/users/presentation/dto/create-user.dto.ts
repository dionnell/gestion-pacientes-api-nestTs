import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  PROFESSION_TYPES,
  USER_ROLES,
  type ProfessionType,
  type UserRole,
} from '../../../../common/domain/user-role';

export class CreateUserDto {
  @ApiProperty({ example: 'luis@correo.cl' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email!: string;

  @ApiProperty({ description: 'Contraseña inicial (mínimo 10 caracteres)' })
  @IsString()
  @MinLength(10, { message: 'La contraseña debe tener al menos 10 caracteres' })
  @MaxLength(72)
  password!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  firstName!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  lastName!: string;

  @ApiProperty({ enum: USER_ROLES })
  @IsIn(USER_ROLES)
  role!: UserRole;

  @ApiPropertyOptional({
    enum: PROFESSION_TYPES,
    description: 'Obligatoria si el rol es PROFESSIONAL',
  })
  @IsOptional()
  @IsIn(PROFESSION_TYPES)
  profession?: ProfessionType;
}
