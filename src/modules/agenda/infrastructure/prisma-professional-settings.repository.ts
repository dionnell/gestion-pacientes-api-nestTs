import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { ProfessionalSettingsRepository } from '../domain/agenda.repositories';
import type { ProfessionalSettings } from '../domain/professional-settings';
import {
  WEEKDAYS,
  parseWorkingHours,
  type DayHours,
} from '../domain/working-hours';

interface SettingsRow {
  userId: string;
  appointmentDurationMinutes: number;
  workingHours: unknown;
}

const SETTINGS_FIELDS = {
  userId: true,
  appointmentDurationMinutes: true,
  workingHours: true,
} as const;

function toSettings(row: SettingsRow): ProfessionalSettings {
  return {
    professionalId: row.userId,
    appointmentDurationMinutes: row.appointmentDurationMinutes,
    workingHours: parseWorkingHours(row.workingHours),
  };
}

@Injectable()
export class PrismaProfessionalSettingsRepository implements ProfessionalSettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async find(
    organizationId: string,
    professionalId: string,
  ): Promise<ProfessionalSettings | null> {
    const row: SettingsRow | null = await this.prisma
      .forTenant(organizationId)
      .professionalSettings.findFirst({
        where: { userId: professionalId },
        select: SETTINGS_FIELDS,
      });
    return row ? toSettings(row) : null;
  }

  async listByOrganization(
    organizationId: string,
  ): Promise<ProfessionalSettings[]> {
    const rows: SettingsRow[] = await this.prisma
      .forTenant(organizationId)
      .professionalSettings.findMany({ select: SETTINGS_FIELDS });
    return rows.map(toSettings);
  }

  async save(
    organizationId: string,
    settings: ProfessionalSettings,
  ): Promise<void> {
    const tenant = this.prisma.forTenant(organizationId);

    // Se guarda con claves de texto ("1" a "7"): lunes = 1 ... domingo = 7.
    const workingHours: Record<string, DayHours | null> = {};
    for (const weekday of WEEKDAYS) {
      workingHours[String(weekday)] = settings.workingHours[weekday];
    }

    const { count }: { count: number } =
      await tenant.professionalSettings.updateMany({
        where: { userId: settings.professionalId },
        data: {
          appointmentDurationMinutes: settings.appointmentDurationMinutes,
          workingHours,
        },
      });

    if (count === 0) {
      await tenant.professionalSettings.create({
        data: {
          organizationId,
          userId: settings.professionalId,
          appointmentDurationMinutes: settings.appointmentDurationMinutes,
          workingHours,
        },
      });
    }
  }
}
