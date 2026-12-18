import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, Matches } from 'class-validator';
import {
  APPOINTMENT_STATUSES,
  type AppointmentStatus,
} from '../../domain/appointment';
import { DATE_RULE, TIME_RULE } from './agenda-fields';

export class UpdateStatusDto {
  @ApiProperty({ enum: APPOINTMENT_STATUSES })
  @IsIn(APPOINTMENT_STATUSES)
  status!: AppointmentStatus;
}

export class RescheduleDto {
  @ApiProperty({ example: '2026-12-23' })
  @Matches(DATE_RULE.pattern, { message: DATE_RULE.message })
  date!: string;

  @ApiProperty({ example: '11:00' })
  @Matches(TIME_RULE.pattern, { message: TIME_RULE.message })
  time!: string;

  @ApiPropertyOptional({ minimum: 45 })
  @IsOptional()
  @IsInt()
  durationMinutes?: number;
}
