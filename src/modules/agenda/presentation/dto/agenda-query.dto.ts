import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, Matches } from 'class-validator';
import { DATE_RULE } from './agenda-fields';

export class AgendaQueryDto {
  @ApiProperty({ example: '2026-12-14', description: 'Desde (hora de Chile)' })
  @Matches(DATE_RULE.pattern, { message: DATE_RULE.message })
  from!: string;

  @ApiProperty({
    example: '2026-12-20',
    description: 'Hasta, inclusive (máximo 42 días)',
  })
  @Matches(DATE_RULE.pattern, { message: DATE_RULE.message })
  to!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  professionalId?: string;
}
