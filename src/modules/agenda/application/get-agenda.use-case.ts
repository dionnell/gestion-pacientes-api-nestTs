import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import {
  daysBetween,
  isValidLocalDate,
  localDateRangeToUtc,
} from '../../../common/time/clinic-time';
import type { AppointmentView } from '../domain/appointment';
import {
  AppointmentRepository,
  TimeBlockRepository,
} from '../domain/agenda.repositories';
import type { TimeBlock } from '../domain/time-block';

export const MAX_AGENDA_DAYS = 42;

export interface AgendaQuery {
  /** YYYY-MM-DD (hora de Chile) */
  from: string;
  to: string;
  professionalId?: string;
}

export interface Agenda {
  appointments: AppointmentView[];
  blocks: TimeBlock[];
}

@Injectable()
export class GetAgendaUseCase {
  constructor(
    private readonly appointments: AppointmentRepository,
    private readonly blocks: TimeBlockRepository,
  ) {}

  async execute(actor: AuthenticatedUser, query: AgendaQuery): Promise<Agenda> {
    if (!isValidLocalDate(query.from) || !isValidLocalDate(query.to)) {
      throw new BadRequestException('Las fechas no son válidas');
    }
    const days = daysBetween(query.from, query.to);
    if (days < 0 || days + 1 > MAX_AGENDA_DAYS) {
      throw new BadRequestException(
        `El rango debe ser de 1 a ${MAX_AGENDA_DAYS} días`,
      );
    }

    // Un profesional solo ve su propia agenda.
    if (
      actor.role === 'PROFESSIONAL' &&
      query.professionalId &&
      query.professionalId !== actor.id
    ) {
      throw new ForbiddenException('Solo puedes ver tu propia agenda');
    }
    const professionalId =
      actor.role === 'PROFESSIONAL' ? actor.id : query.professionalId;

    const range = localDateRangeToUtc(query.from, query.to);
    const [appointments, blocks] = await Promise.all([
      this.appointments.listBetween(actor.organizationId, range, {
        professionalId,
      }),
      this.blocks.listBetween(actor.organizationId, range, professionalId),
    ]);
    return { appointments, blocks };
  }
}
