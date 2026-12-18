import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { DATE_RULE, TIME_RULE } from './agenda-fields';

export class CreateTimeBlockDto {
  @ApiPropertyOptional({
    nullable: true,
    description:
      'Sin profesional = bloquea a toda la consulta (feriado, cierre)',
  })
  @IsOptional()
  @IsUUID()
  professionalId?: string | null;

  @ApiProperty({ example: '2026-12-25' })
  @Matches(DATE_RULE.pattern, { message: DATE_RULE.message })
  startDate!: string;

  @ApiPropertyOptional({
    example: '2026-12-25',
    description: 'Solo para bloqueos de día completo',
  })
  @IsOptional()
  @Matches(DATE_RULE.pattern, { message: DATE_RULE.message })
  endDate?: string;

  @ApiProperty({
    description: 'true = días completos; false = un tramo de horas de un día',
  })
  @IsBoolean()
  allDay!: boolean;

  @ApiPropertyOptional({ example: '13:00' })
  @IsOptional()
  @Matches(TIME_RULE.pattern, { message: TIME_RULE.message })
  startTime?: string;

  @ApiPropertyOptional({ example: '14:00' })
  @IsOptional()
  @Matches(TIME_RULE.pattern, { message: TIME_RULE.message })
  endTime?: string;

  @ApiProperty({ example: 'Navidad' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  reason!: string;
}
