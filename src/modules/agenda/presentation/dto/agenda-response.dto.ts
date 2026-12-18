import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CLINIC_TIME_ZONE } from '../../../../common/time/clinic-time';
import {
  PROFESSION_TYPES,
  type ProfessionType,
} from '../../../../common/domain/user-role';
import type { Agenda } from '../../application/get-agenda.use-case';
import type {
  CreateAppointmentsResult,
  SlotConflict,
} from '../../application/create-appointments.use-case';
import type { CreateTimeBlockResult } from '../../application/time-blocks.use-cases';
import type { ProfessionalWithSettings } from '../../application/list-professionals.use-case';
import {
  APPOINTMENT_STATUSES,
  type AppointmentStatus,
  type AppointmentView,
} from '../../domain/appointment';
import type { ProfessionalSettings } from '../../domain/professional-settings';
import type { TimeBlock } from '../../domain/time-block';
import { WEEKDAYS } from '../../domain/working-hours';

class PersonDto {
  @ApiProperty() id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
}

class ProfessionalRefDto extends PersonDto {
  @ApiPropertyOptional({ enum: PROFESSION_TYPES, nullable: true })
  profession!: ProfessionType | null;
}

export class AppointmentResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: PersonDto }) patient!: PersonDto;
  @ApiProperty({ type: ProfessionalRefDto }) professional!: ProfessionalRefDto;
  @ApiProperty({ description: 'Instante en UTC (ISO 8601)' }) startsAt!: string;
  @ApiProperty() endsAt!: string;
  @ApiProperty({ enum: APPOINTMENT_STATUSES }) status!: AppointmentStatus;
  @ApiPropertyOptional({ nullable: true }) recurrenceId!: string | null;
}

export class TimeBlockResponseDto {
  @ApiProperty() id!: string;
  @ApiPropertyOptional({ nullable: true }) professionalId!: string | null;
  @ApiPropertyOptional({ nullable: true }) professionalName!: string | null;
  @ApiProperty() startsAt!: string;
  @ApiProperty() endsAt!: string;
  @ApiProperty() reason!: string;
}

export class AgendaResponseDto {
  @ApiProperty({ example: CLINIC_TIME_ZONE }) timeZone!: string;
  @ApiProperty({ type: [AppointmentResponseDto] })
  appointments!: AppointmentResponseDto[];
  @ApiProperty({ type: [TimeBlockResponseDto] })
  blocks!: TimeBlockResponseDto[];
}

export class SlotConflictDto {
  @ApiProperty() date!: string;
  @ApiProperty() time!: string;
  @ApiProperty({
    enum: ['INVALID_TIME', 'PAST', 'OUTSIDE_HOURS', 'BLOCKED', 'OVERLAP'],
  })
  reason!: string;
}

export class CreateAppointmentsResponseDto {
  @ApiProperty({ type: [AppointmentResponseDto] })
  created!: AppointmentResponseDto[];
  @ApiProperty({ type: [SlotConflictDto] }) skipped!: SlotConflictDto[];
}

export class CreateTimeBlockResponseDto {
  @ApiProperty({ type: TimeBlockResponseDto }) block!: TimeBlockResponseDto;
  @ApiProperty({ description: 'Citas activas que ya estaban en ese horario' })
  affectedAppointments!: number;
}

export class SettingsResponseDto {
  @ApiProperty() professionalId!: string;
  @ApiProperty() appointmentDurationMinutes!: number;
  @ApiProperty({ type: 'object', additionalProperties: true })
  workingHours!: Record<string, { start: string; end: string } | null>;
}

export class ProfessionalResponseDto extends ProfessionalRefDto {
  @ApiProperty({ type: SettingsResponseDto }) settings!: SettingsResponseDto;
}

export function toAppointmentResponse(
  a: AppointmentView,
): AppointmentResponseDto {
  return {
    id: a.id,
    patient: a.patient,
    professional: a.professional,
    startsAt: a.startsAt.toISOString(),
    endsAt: a.endsAt.toISOString(),
    status: a.status,
    recurrenceId: a.recurrenceId,
  };
}

export function toTimeBlockResponse(b: TimeBlock): TimeBlockResponseDto {
  return {
    ...b,
    startsAt: b.startsAt.toISOString(),
    endsAt: b.endsAt.toISOString(),
  };
}

export function toAgendaResponse(agenda: Agenda): AgendaResponseDto {
  return {
    timeZone: CLINIC_TIME_ZONE,
    appointments: agenda.appointments.map(toAppointmentResponse),
    blocks: agenda.blocks.map(toTimeBlockResponse),
  };
}

export function toCreateAppointmentsResponse(
  result: CreateAppointmentsResult,
): CreateAppointmentsResponseDto {
  return {
    created: result.created.map(toAppointmentResponse),
    skipped: result.skipped.map((s: SlotConflict) => ({ ...s })),
  };
}

export function toCreateTimeBlockResponse(
  result: CreateTimeBlockResult,
): CreateTimeBlockResponseDto {
  return {
    block: toTimeBlockResponse(result.block),
    affectedAppointments: result.affectedAppointments,
  };
}

export function toSettingsResponse(
  settings: ProfessionalSettings,
): SettingsResponseDto {
  const workingHours: SettingsResponseDto['workingHours'] = {};
  for (const weekday of WEEKDAYS) {
    workingHours[String(weekday)] = settings.workingHours[weekday];
  }
  return {
    professionalId: settings.professionalId,
    appointmentDurationMinutes: settings.appointmentDurationMinutes,
    workingHours,
  };
}

export function toProfessionalResponse(
  item: ProfessionalWithSettings,
): ProfessionalResponseDto {
  const { professional } = item;
  return {
    id: professional.id,
    firstName: professional.firstName,
    lastName: professional.lastName,
    profession: professional.profession,
    settings: toSettingsResponse(item.settings),
  };
}
