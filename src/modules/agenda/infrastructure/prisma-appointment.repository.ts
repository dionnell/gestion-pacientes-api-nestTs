import { Injectable } from '@nestjs/common';
import type { ProfessionType } from '../../../common/domain/user-role';
import { isExclusionViolation } from '../../../infrastructure/database/prisma-errors';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import {
  AppointmentRepository,
  type AppointmentFilter,
} from '../domain/agenda.repositories';
import {
  ACTIVE_STATUSES,
  SlotTakenError,
  type AppointmentStatus,
  type AppointmentView,
  type NewAppointment,
} from '../domain/appointment';
import type { TimeRange } from '../domain/slot-rules';

interface AppointmentRow {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  recurrenceId: string | null;
  patient: { id: string; firstName: string; lastName: string };
  professional: {
    id: string;
    firstName: string;
    lastName: string;
    profession: ProfessionType | null;
  };
}

const APPOINTMENT_FIELDS = {
  id: true,
  startsAt: true,
  endsAt: true,
  status: true,
  recurrenceId: true,
  patient: { select: { id: true, firstName: true, lastName: true } },
  professional: {
    select: { id: true, firstName: true, lastName: true, profession: true },
  },
} as const;

function toView(row: AppointmentRow): AppointmentView {
  return { ...row };
}

@Injectable()
export class PrismaAppointmentRepository implements AppointmentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listBetween(
    organizationId: string,
    range: TimeRange,
    filter: AppointmentFilter,
  ): Promise<AppointmentView[]> {
    const rows: AppointmentRow[] = await this.prisma
      .forTenant(organizationId)
      .appointment.findMany({
        where: {
          startsAt: { lt: range.endsAt },
          endsAt: { gt: range.startsAt },
          ...(filter.professionalId && {
            professionalId: filter.professionalId,
          }),
          ...(filter.patientId && { patientId: filter.patientId }),
        },
        orderBy: { startsAt: 'asc' },
        select: APPOINTMENT_FIELDS,
      });
    return rows.map(toView);
  }

  async findById(
    organizationId: string,
    id: string,
  ): Promise<AppointmentView | null> {
    const row: AppointmentRow | null = await this.prisma
      .forTenant(organizationId)
      .appointment.findFirst({ where: { id }, select: APPOINTMENT_FIELDS });
    return row ? toView(row) : null;
  }

  async listBusyRanges(
    organizationId: string,
    professionalId: string,
    range: TimeRange,
    excludeId?: string,
  ): Promise<TimeRange[]> {
    const rows: TimeRange[] = await this.prisma
      .forTenant(organizationId)
      .appointment.findMany({
        where: {
          professionalId,
          status: { in: ACTIVE_STATUSES },
          startsAt: { lt: range.endsAt },
          endsAt: { gt: range.startsAt },
          ...(excludeId && { id: { not: excludeId } }),
        },
        select: { startsAt: true, endsAt: true },
      });
    return rows;
  }

  async createMany(
    organizationId: string,
    items: NewAppointment[],
  ): Promise<AppointmentView[]> {
    const tenant = this.prisma.forTenant(organizationId);

    try {
      // Una sola sentencia SQL: se crean todas las citas o ninguna.
      await tenant.appointment.createMany({
        data: items.map((item) => ({
          id: item.id,
          organizationId,
          patientId: item.patientId,
          professionalId: item.professionalId,
          startsAt: item.startsAt,
          endsAt: item.endsAt,
          recurrenceId: item.recurrenceId,
        })),
      });
    } catch (error) {
      if (isExclusionViolation(error)) throw new SlotTakenError();
      throw error;
    }

    const rows: AppointmentRow[] = await tenant.appointment.findMany({
      where: { id: { in: items.map((item) => item.id) } },
      orderBy: { startsAt: 'asc' },
      select: APPOINTMENT_FIELDS,
    });
    return rows.map(toView);
  }

  async update(
    organizationId: string,
    id: string,
    changes: Partial<TimeRange> & { status?: AppointmentStatus },
  ): Promise<AppointmentView | null> {
    try {
      const { count }: { count: number } = await this.prisma
        .forTenant(organizationId)
        .appointment.updateMany({
          where: { id },
          data: {
            ...(changes.startsAt && { startsAt: changes.startsAt }),
            ...(changes.endsAt && { endsAt: changes.endsAt }),
            ...(changes.status && { status: changes.status }),
          },
        });
      if (count === 0) return null;
    } catch (error) {
      if (isExclusionViolation(error)) throw new SlotTakenError();
      throw error;
    }
    return this.findById(organizationId, id);
  }

  async cancelFollowing(
    organizationId: string,
    recurrenceId: string,
    from: Date,
  ): Promise<number> {
    const { count }: { count: number } = await this.prisma
      .forTenant(organizationId)
      .appointment.updateMany({
        where: {
          recurrenceId,
          startsAt: { gte: from },
          status: { in: ACTIVE_STATUSES },
        },
        data: { status: 'CANCELLED' },
      });
    return count;
  }

  async countActiveOverlapping(
    organizationId: string,
    range: TimeRange,
    professionalId: string | null,
  ): Promise<number> {
    const count: number = await this.prisma
      .forTenant(organizationId)
      .appointment.count({
        where: {
          status: { in: ACTIVE_STATUSES },
          startsAt: { lt: range.endsAt },
          endsAt: { gt: range.startsAt },
          ...(professionalId && { professionalId }),
        },
      });
    return count;
  }
}
