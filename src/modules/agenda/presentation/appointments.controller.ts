import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { CurrentUser } from '../../../common/auth/decorators/current-user.decorator';
import { CreateAppointmentsUseCase } from '../application/create-appointments.use-case';
import {
  CancelSeriesUseCase,
  RescheduleAppointmentUseCase,
  UpdateAppointmentStatusUseCase,
} from '../application/manage-appointment.use-cases';
import type { Weekday } from '../domain/working-hours';
import { RescheduleDto, UpdateStatusDto } from './dto/appointment-actions.dto';
import {
  AppointmentResponseDto,
  CreateAppointmentsResponseDto,
  toAppointmentResponse,
  toCreateAppointmentsResponse,
} from './dto/agenda-response.dto';
import { CreateAppointmentDto } from './dto/create-appointment.dto';

@ApiTags('agenda')
@ApiBearerAuth()
@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly createAppointments: CreateAppointmentsUseCase,
    private readonly updateStatus: UpdateAppointmentStatusUseCase,
    private readonly reschedule: RescheduleAppointmentUseCase,
    private readonly cancelSeries: CancelSeriesUseCase,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Agenda una cita o una serie recurrente',
    description:
      'Si alguna sesión no se puede agendar responde 409 con la lista de conflictos. ' +
      'Con skipConflicts=true agenda las libres y devuelve las omitidas.',
  })
  @ApiCreatedResponse({ type: CreateAppointmentsResponseDto })
  @ApiConflictResponse({ description: 'Horario no disponible' })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateAppointmentDto,
  ): Promise<CreateAppointmentsResponseDto> {
    const result = await this.createAppointments.execute(actor, {
      patientId: dto.patientId,
      professionalId: dto.professionalId,
      date: dto.date,
      time: dto.time,
      durationMinutes: dto.durationMinutes,
      skipConflicts: dto.skipConflicts,
      recurrence: dto.recurrence && {
        everyWeeks: dto.recurrence.everyWeeks,
        weekdays: (dto.recurrence.weekdays ?? []) as Weekday[],
        occurrences: dto.recurrence.occurrences,
      },
    });
    return toCreateAppointmentsResponse(result);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Cambia el estado: confirmada, realizada, no asistió o cancelada',
  })
  @ApiOkResponse({ type: AppointmentResponseDto })
  async setStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStatusDto,
  ): Promise<AppointmentResponseDto> {
    return toAppointmentResponse(
      await this.updateStatus.execute(actor, id, dto.status),
    );
  }

  @Patch(':id/reschedule')
  @ApiOperation({
    summary: 'Mueve la cita a otro día u hora (vuelve a quedar "agendada")',
  })
  @ApiOkResponse({ type: AppointmentResponseDto })
  async move(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleDto,
  ): Promise<AppointmentResponseDto> {
    return toAppointmentResponse(await this.reschedule.execute(actor, id, dto));
  }

  @Post(':id/cancel-series')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cancela esta cita y todas las siguientes de su serie recurrente',
  })
  async cancelFollowing(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ cancelled: number }> {
    return this.cancelSeries.execute(actor, id);
  }
}
