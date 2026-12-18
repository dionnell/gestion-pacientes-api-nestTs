import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import {
  addLocalDays,
  daysBetween,
  isValidLocalDate,
  localToUtc,
  startOfLocalDay,
  timeToMinutes,
} from '../../../common/time/clinic-time';
import { AuditTrail } from '../../audit/application/audit-trail.service';
import { assertCanManageAgendaOf } from '../domain/agenda-permissions';
import {
  AppointmentRepository,
  ProfessionalDirectory,
  TimeBlockRepository,
} from '../domain/agenda.repositories';
import type { TimeBlock } from '../domain/time-block';

const MAX_BLOCK_DAYS = 366;

export interface CreateTimeBlockInput {
  /** null/undefined = toda la consulta (feriado, cierre) */
  professionalId?: string | null;
  startDate: string;
  endDate?: string;
  allDay: boolean;
  startTime?: string;
  endTime?: string;
  reason: string;
}

export interface CreateTimeBlockResult {
  block: TimeBlock;
  /** Citas activas que ya estaban en ese horario (no se cancelan solas). */
  affectedAppointments: number;
}

@Injectable()
export class CreateTimeBlockUseCase {
  constructor(
    private readonly blocks: TimeBlockRepository,
    private readonly appointments: AppointmentRepository,
    private readonly professionals: ProfessionalDirectory,
    private readonly audit: AuditTrail,
  ) {}

  async execute(
    actor: AuthenticatedUser,
    input: CreateTimeBlockInput,
  ): Promise<CreateTimeBlockResult> {
    const professionalId = input.professionalId ?? null;

    if (professionalId === null) {
      if (actor.role === 'PROFESSIONAL') {
        throw new ForbiddenException(
          'Solo administración o secretaría pueden bloquear a toda la consulta',
        );
      }
    } else {
      assertCanManageAgendaOf(actor, professionalId);
      if (
        !(await this.professionals.find(actor.organizationId, professionalId))
      ) {
        throw new NotFoundException('Profesional no encontrado');
      }
    }

    const reason = input.reason.trim();
    if (!reason) throw new BadRequestException('Indica el motivo del bloqueo');

    const { startsAt, endsAt } = this.resolveRange(input);

    const block = await this.blocks.create(actor.organizationId, {
      professionalId,
      startsAt,
      endsAt,
      reason,
    });
    const affectedAppointments = await this.appointments.countActiveOverlapping(
      actor.organizationId,
      { startsAt, endsAt },
      professionalId,
    );

    await this.audit.record(actor, {
      action: 'CREATE',
      entity: 'TimeBlock',
      entityId: block.id,
    });
    return { block, affectedAppointments };
  }

  private resolveRange(input: CreateTimeBlockInput): {
    startsAt: Date;
    endsAt: Date;
  } {
    if (!isValidLocalDate(input.startDate)) {
      throw new BadRequestException('La fecha no es válida');
    }

    if (input.allDay) {
      const endDate = input.endDate ?? input.startDate;
      if (!isValidLocalDate(endDate) || endDate < input.startDate) {
        throw new BadRequestException('La fecha de término no es válida');
      }
      if (daysBetween(input.startDate, endDate) + 1 > MAX_BLOCK_DAYS) {
        throw new BadRequestException(
          `El bloqueo no puede durar más de ${MAX_BLOCK_DAYS} días`,
        );
      }
      return {
        startsAt: startOfLocalDay(input.startDate),
        endsAt: startOfLocalDay(addLocalDays(endDate, 1)),
      };
    }

    if (!input.startTime || !input.endTime) {
      throw new BadRequestException('Indica la hora de inicio y de término');
    }
    if (timeToMinutes(input.endTime) <= timeToMinutes(input.startTime)) {
      throw new BadRequestException(
        'La hora de término debe ser posterior a la de inicio',
      );
    }
    const startsAt = localToUtc(input.startDate, input.startTime);
    const endsAt = localToUtc(input.startDate, input.endTime);
    if (!startsAt || !endsAt) {
      throw new BadRequestException(
        'Esa hora no existe ese día (cambio de horario)',
      );
    }
    return { startsAt, endsAt };
  }
}

@Injectable()
export class DeleteTimeBlockUseCase {
  constructor(
    private readonly blocks: TimeBlockRepository,
    private readonly audit: AuditTrail,
  ) {}

  async execute(actor: AuthenticatedUser, id: string): Promise<void> {
    const block = await this.blocks.findById(actor.organizationId, id);
    if (!block) throw new NotFoundException('Bloqueo no encontrado');

    if (block.professionalId === null) {
      if (actor.role === 'PROFESSIONAL') {
        throw new ForbiddenException(
          'Solo administración o secretaría pueden quitar bloqueos de toda la consulta',
        );
      }
    } else {
      assertCanManageAgendaOf(actor, block.professionalId);
    }

    await this.blocks.delete(actor.organizationId, id);
    await this.audit.record(actor, {
      action: 'ARCHIVE',
      entity: 'TimeBlock',
      entityId: id,
    });
  }
}
