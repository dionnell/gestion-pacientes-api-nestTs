import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  BIRTH_DATE_PATTERN,
  PHONE_PATTERN,
  emptyToNull,
} from './patient-fields';

/** Todos los campos son opcionales. Enviar "" o null en un dato opcional lo borra. */
export class UpdatePatientDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  lastName?: string;

  @ApiPropertyOptional({ nullable: true })
  @Transform(emptyToNull)
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(PHONE_PATTERN, { message: 'El teléfono no es válido' })
  phone?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'YYYY-MM-DD' })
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
}
