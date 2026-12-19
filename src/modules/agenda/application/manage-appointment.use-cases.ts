import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import {
  isValidLocalDate,
  localToUtc,
  timeToMinutes,
  toLocal,
} from '../../../common/time/clinic-time';
import { Clock } from '../../../common/time/clock';
import { AuditTrail } from '../../audit/application/audit-trail.service';
import { assertCanManageAgendaOf } from '../domain/agenda-permissions';
import {
  AppointmentRepository,
  ProfessionalSettingsRepository,
  TimeBlockRepository,
} from '../domain/agenda.repositories';
import {
  ACTIVE_STATUSES,
  SlotTakenError,
  canTransition,
  requiresStarted,
  type AppointmentStatus,
  type AppointmentView,
} from '../domain/appointment';
import {
  defaultSettings,
  validateDuration,
} from '../domain/professional-settings';
import { VIOLATION_MESSAGES, findSlotViolation } from '../domain/slot-rules';
import { TIME_STEP_MINUTES } from '../domain/working-hours';

async function loadManageable(
  appointments: AppointmentRepository,
  actor: AuthenticatedUser,
  id: string,
): Promise<AppointmentView> {
  const appointment = await appointments.findById(actor.organizationId, id);
  if (!appointment) throw new NotFoundException('Cita no encontrada');
  assertCanManageAgendaOf(actor, appointment.professional.id);
  return appointment;
}

@Injectable()
export class UpdateAppointmentStatusUseCase {
  constructor(
    private readonly appointments: AppointmentRepository,
    private readonly audit: AuditTrail,
    private readonly clock: Clock,
  ) {}

  async execute(
    actor: AuthenticatedUser,
    id: string,
    status: AppointmentStatus,
  ): Promise<AppointmentView> {
    const current = await loadManageable(this.appointments, actor, id);

    if (!canTransition(current.status, status)) {
      throw new ConflictException(
        'No se puede cambiar el estado de la cita a ese valor',
      );
    }
    if (requiresStarted(status) && current.startsAt > this.clock.now()) {
      throw new ConflictException(
        'Solo se puede marcar como realizada o inasistencia una cita que ya comenzó',
      );
    }

    const updated = await this.appointments.update(actor.organizationId, id, {
      status,
    });
    if (!updated) throw new NotFoundException('Cita no encontrada');

    await this.audit.record(actor, {
      action: 'UPDATE',
      entity: 'Appointment',
      entityId: id,
      metadata: { status },
    });
    return updated;
  }
}

export interface RescheduleInput {
  date: string;
  time: string;
  durationMinutes?: number;
}

@Injectable()
export class RescheduleAppointmentUseCase {
  constructor(
    private readonly appointments: AppointmentRepository,
    private readonly blocks: TimeBlockRepository,
    private readonly settings: ProfessionalSettingsRepository,
    private readonly audit: AuditTrail,
    private readonly clock: Clock,
  ) {}

  async execute(
    actor: AuthenticatedUser,
    id: string,
    input: RescheduleInput,
  ): Promise<AppointmentView> {
    const current = await loadManageable(this.appointments, actor, id);
    if (!ACTIVE_STATUSES.includes(current.status)) {
      throw new ConflictException(
        'Solo se pueden reprogramar citas agendadas o confirmadas',
      );
    }
    if (!isValidLocalDate(input.date)) {
      throw new BadRequestException('La fecha no es válida');
    }
    if (timeToMinutes(input.time) % TIME_STEP_MINUTES !== 0) {
      throw new BadRequestException(
        `La hora debe ser múltiplo de ${TIME_STEP_MINUTES} minutos`,
      );
    }

    const currentMinutes = Math.round(
      (current.endsAt.getTime() - current.startsAt.getTime()) / 60_000,
    );
    const durationMinutes = input.durationMinutes ?? currentMinutes;
    const durationError = validateDuration(durationMinutes);
    if (durationError) throw new BadRequestException(durationError);

    const startsAt = localToUtc(input.date, input.time);
    if (!startsAt) throw new ConflictException(VIOLATION_MESSAGES.INVALID_TIME);
    const slot = {
      startsAt,
      endsAt: new Date(startsAt.getTime() + durationMinutes * 60_000),
    };

    const professionalId = current.professional.id;
    const settings =
      (await this.settings.find(actor.organizationId, professionalId)) ??
      defaultSettings(professionalId);
    const [busy, blocks] = await Promise.all([
      this.appointments.listBusyRanges(
        actor.organizationId,
        professionalId,
        slot,
        id,
      ),
      this.blocks.listBetween(actor.organizationId, slot, professionalId),
    ]);

    const violation = findSlotViolation(slot, {
      now: this.clock.now(),
      workingHours: settings.workingHours,
      busy,
      blocks,
    });
    if (violation) throw new ConflictException(VIOLATION_MESSAGES[violation]);

    let updated: AppointmentView | null;
    try {
      // Al moverla, vuelve a "agendada": hay que reconfirmar con el paciente.
      updated = await this.appointments.update(actor.organizationId, id, {
        ...slot,
        status: 'SCHEDULED',
      });
    } catch (error) {
      if (error instanceof SlotTakenError) {
        throw new ConflictException(
          'Otra persona acaba de ocupar ese horario. Elige otro.',
        );
      }
      throw error;
    }
    if (!updated) throw new NotFoundException('Cita no encontrada');

    await this.audit.record(actor, {
      action: 'UPDATE',
      entity: 'Appointment',
      entityId: id,
      metadata: { rescheduledFrom: toLocal(current.startsAt).date },
    });
    return updated;
  }
}

/** Cancela esta cita y todas las siguientes de su serie recurrente. */
@Injectable()
export class CancelSeriesUseCase {
  constructor(
    private readonly appointments: AppointmentRepository,
    private readonly audit: AuditTrail,
  ) {}

  async execute(
    actor: AuthenticatedUser,
    id: string,
  ): Promise<{ cancelled: number }> {
    const current = await loadManageable(this.appointments, actor, id);
    if (!current.recurrenceId) {
      throw new BadRequestException(
        'La cita no pertenece a una serie recurrente',
      );
    }

    const cancelled = await this.appointments.cancelFollowing(
      actor.organizationId,
      current.recurrenceId,
      current.startsAt,
    );

    await this.audit.record(actor, {
      action: 'UPDATE',
      entity: 'Appointment',
      entityId: id,
      metadata: { status: 'CANCELLED', sessions: String(cancelled) },
    });
    return { cancelled };
  }
}
