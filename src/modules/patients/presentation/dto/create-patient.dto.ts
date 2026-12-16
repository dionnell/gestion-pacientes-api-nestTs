import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { CONSENT_TYPES, type ConsentType } from '../../domain/consent';
import {
  BIRTH_DATE_PATTERN,
  PHONE_PATTERN,
  emptyToNull,
} from './patient-fields';

export class CreatePatientDto {
  @ApiProperty({ example: 'Camila' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  firstName!: string;

  @ApiProperty({ example: 'Rojas' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  lastName!: string;

  @ApiPropertyOptional({ example: 'camila@correo.cl', nullable: true })
  @Transform(emptyToNull)
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ example: '+56 9 1234 5678', nullable: true })
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(PHONE_PATTERN, { message: 'El teléfono no es válido' })
  phone?: string | null;

  @ApiPropertyOptional({
    example: '1990-05-21',
    description: 'YYYY-MM-DD',
    nullable: true,
  })
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(BIRTH_DATE_PATTERN, {
    message: 'La fecha debe tener el formato AAAA-MM-DD',
  })
  birthDate?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reasonForVisit?: string | null;

  @ApiPropertyOptional({
    enum: CONSENT_TYPES,
    isArray: true,
    description: 'Consentimientos que el paciente aceptó al registrarse',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(CONSENT_TYPES, { each: true })
  consents?: ConsentType[];
}
