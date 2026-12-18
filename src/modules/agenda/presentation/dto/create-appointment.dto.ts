import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { DATE_RULE, TIME_RULE } from './agenda-fields';

export class RecurrenceDto {
  @ApiProperty({
    minimum: 1,
    maximum: 4,
    description: 'Cada cuántas semanas se repite',
  })
  @IsInt()
  @Min(1)
  @Max(4)
  everyWeeks!: number;

  @ApiPropertyOptional({
    type: [Number],
    description:
      'Días de la semana (1 = lunes ... 7 = domingo). Vacío = el mismo día de la primera cita',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays?: number[];

  @ApiProperty({
    minimum: 2,
    maximum: 60,
    description: 'Total de sesiones, contando la primera',
  })
  @IsInt()
  @Min(2)
  @Max(60)
  occurrences!: number;
}

export class CreateAppointmentDto {
  @ApiProperty() @IsUUID() patientId!: string;
  @ApiProperty() @IsUUID() professionalId!: string;

  @ApiProperty({ example: '2026-12-22', description: 'Fecha en hora de Chile' })
  @Matches(DATE_RULE.pattern, { message: DATE_RULE.message })
  date!: string;

  @ApiProperty({ example: '10:00', description: 'Hora en hora de Chile' })
  @Matches(TIME_RULE.pattern, { message: TIME_RULE.message })
  time!: string;

  @ApiPropertyOptional({
    minimum: 45,
    description: 'Si se omite, usa la duración configurada por el profesional',
  })
  @IsOptional()
  @IsInt()
  durationMinutes?: number;

  @ApiPropertyOptional({ type: RecurrenceDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => RecurrenceDto)
  recurrence?: RecurrenceDto;

  @ApiPropertyOptional({
    description:
      'En una serie, agenda las sesiones libres y omite las que chocan',
  })
  @IsOptional()
  @IsBoolean()
  skipConflicts?: boolean;
}
