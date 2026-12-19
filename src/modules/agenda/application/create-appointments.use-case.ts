import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import {
  isValidLocalDate,
  localToUtc,
  timeToMinutes,
} from '../../../common/time/clinic-time';
import { Clock } from '../../../common/time/clock';
import { AuditTrail } from '../../audit/application/audit-trail.service';
import { assertCanManageAgendaOf } from '../domain/agenda-permissions';
import {
  AppointmentRepository,
  PatientDirectory,
  ProfessionalDirectory,
  ProfessionalSettingsRepository,
  TimeBlockRepository,
} from '../domain/agenda.repositories';
import {
  SlotTakenError,
  type AppointmentView,
  type NewAppointment,
} from '../domain/appointment';
import {
  defaultSettings,
  validateDuration,
} from '../domain/professional-settings';
import {
  generateOccurrenceDates,
  validateRecurrence,
  type Recurrence,
} from '../domain/recurrence';
import {
  VIOLATION_MESSAGES,
  findSlotViolation,
  type SlotViolation,
  type TimeRange,
} from '../domain/slot-rules';
import { TIME_STEP_MINUTES } from '../domain/working-hours';

export interface CreateAppointmentsInput {
  patientId: string;
  professionalId: string;
  /** YYYY-MM-DD, hora de Chile */
  date: string;
  /** HH:mm, hora de Chile */
  time: string;
  /** Si no se indica, usa la duración configurada por el profesional. */
  durationMinutes?: number;
  recurrence?: Recurrence;
  /** En una serie: agenda las sesiones libres y omite las que chocan. */
  skipConflicts?: boolean;
}

export interface SlotConflict {
  date: string;
  time: string;
  reason: SlotViolation;
}

export interface CreateAppointmentsResult {
  created: AppointmentView[];
  skipped: SlotConflict[];
}

@Injectable()
export class CreateAppointmentsUseCase {
  constructor(
    private readonly appointments: AppointmentRepository,
    private readonly blocks: TimeBlockRepository,
    private readonly settings: ProfessionalSettingsRepository,
    private readonly professionals: ProfessionalDirectory,
    private readonly patients: PatientDirectory,
    private readonly audit: AuditTrail,
    private readonly clock: Clock,
  ) {}

  async execute(
    actor: AuthenticatedUser,
    input: CreateAppointmentsInput,
  ): Promise<CreateAppointmentsResult> {
    const organizationId = actor.organizationId;
    assertCanManageAgendaOf(actor, input.professionalId);

    if (!isValidLocalDate(input.date)) {
      throw new BadRequestException('La fecha no es válida');
    }
    if (timeToMinutes(input.time) % TIME_STEP_MINUTES !== 0) {
      throw new BadRequestException(
        `La hora debe ser múltiplo de ${TIME_STEP_MINUTES} minutos`,
      );
    }
    if (input.recurrence) {
      const error = validateRecurrence(input.recurrence);
      if (error) throw new BadRequestException(error);
    }

    if (
      !(await this.professionals.find(organizationId, input.professionalId))
    ) {
      throw new NotFoundException('Profesional no encontrado');
    }
    const patient = await this.patients.find(organizationId, input.patientId);
    if (!patient) throw new NotFoundException('Paciente no encontrado');
    if (patient.status === 'ARCHIVED') {
      throw new ConflictException('El paciente está archivado');
    }

    const settings =
      (await this.settings.find(organizationId, input.professionalId)) ??
      defaultSettings(input.professionalId);
    const durationMinutes =
      input.durationMinutes ?? settings.appointmentDurationMinutes;
    const durationError = validateDuration(durationMinutes);
    if (durationError) throw new BadRequestException(durationError);

    // Fechas de cada sesión y sus instantes UTC (una sola fecha si no hay repetición).
    const dates = input.recurrence
      ? generateOccurrenceDates(input.date, input.recurrence)
      : [input.date];
    const candidates = dates.map((date) => {
      const startsAt = localToUtc(date, input.time);
      return {
        date,
        startsAt,
        endsAt:
          startsAt && new Date(startsAt.getTime() + durationMinutes * 60_000),
      };
    });

    const valid = candidates.filter(
      (c): c is { date: string; startsAt: Date; endsAt: Date } =>
        c.startsAt !== null && c.endsAt !== null,
    );
    const range: TimeRange | null =
      valid.length > 0
        ? {
            startsAt: valid[0].startsAt,
            endsAt: valid[valid.length - 1].endsAt,
          }
        : null;

    const [busy, blocks] = range
      ? await Promise.all([
          this.appointments.listBusyRanges(
            organizationId,
            input.professionalId,
            range,
          ),
          this.blocks.listBetween(organizationId, range, input.professionalId),
        ])
      : [[], []];

    const now = this.clock.now();
    const conflicts: SlotConflict[] = [];
    const available: NewAppointment[] = [];
    const recurrenceId = input.recurrence ? randomUUID() : null;

    for (const candidate of candidates) {
      const violation: SlotViolation | null =
        candidate.startsAt === null || candidate.endsAt === null
          ? 'INVALID_TIME'
          : findSlotViolation(candidate as TimeRange, {
              now,
              workingHours: settings.workingHours,
              busy,
              blocks,
            });

      if (violation) {
        conflicts.push({
          date: candidate.date,
          time: input.time,
          reason: violation,
        });
      } else {
        available.push({
          id: randomUUID(),
          patientId: input.patientId,
          professionalId: input.professionalId,
          startsAt: candidate.startsAt as Date,
          endsAt: candidate.endsAt as Date,
          recurrenceId,
        });
      }
    }

    const mustReject =
      available.length === 0 || (conflicts.length > 0 && !input.skipConflicts);
    if (mustReject) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message:
          candidates.length === 1
            ? VIOLATION_MESSAGES[conflicts[0].reason]
            : `${conflicts.length} de ${candidates.length} sesiones no se pueden agendar`,
        conflicts,
      });
    }

    let created: AppointmentView[];
    try {
      created = await this.appointments.createMany(organizationId, available);
    } catch (error) {
      if (error instanceof SlotTakenError) {
        throw new ConflictException(
          'Otra persona acaba de ocupar ese horario. Elige otro.',
        );
      }
      throw error;
    }

    await this.audit.record(actor, {
      action: 'CREATE',
      entity: 'Appointment',
      entityId: created[0]?.id ?? available[0].id,
      metadata: { sessions: String(created.length) },
    });

    return { created, skipped: conflicts };
  }
}
