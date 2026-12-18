import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { AuditTrail } from '../../audit/application/audit-trail.service';
import {
  ProfessionalDirectory,
  ProfessionalSettingsRepository,
} from '../domain/agenda.repositories';
import {
  defaultSettings,
  validateDuration,
  type ProfessionalSettings,
} from '../domain/professional-settings';
import {
  validateWorkingHours,
  type WorkingHours,
} from '../domain/working-hours';

@Injectable()
export class GetProfessionalSettingsUseCase {
  constructor(
    private readonly directory: ProfessionalDirectory,
    private readonly settings: ProfessionalSettingsRepository,
  ) {}

  async execute(
    organizationId: string,
    professionalId: string,
  ): Promise<ProfessionalSettings> {
    if (!(await this.directory.find(organizationId, professionalId))) {
      throw new NotFoundException('Profesional no encontrado');
    }
    return (
      (await this.settings.find(organizationId, professionalId)) ??
      defaultSettings(professionalId)
    );
  }
}

export interface UpdateSettingsInput {
  appointmentDurationMinutes: number;
  workingHours: WorkingHours;
}

/** El horario y la duración los define el propio profesional (o un administrador). */
@Injectable()
export class UpdateProfessionalSettingsUseCase {
  constructor(
    private readonly directory: ProfessionalDirectory,
    private readonly settings: ProfessionalSettingsRepository,
    private readonly audit: AuditTrail,
  ) {}

  async execute(
    actor: AuthenticatedUser,
    professionalId: string,
    input: UpdateSettingsInput,
  ): Promise<ProfessionalSettings> {
    if (actor.role !== 'ADMIN' && actor.id !== professionalId) {
      throw new ForbiddenException(
        'Solo el administrador o el propio profesional pueden cambiar este horario',
      );
    }
    if (!(await this.directory.find(actor.organizationId, professionalId))) {
      throw new NotFoundException('Profesional no encontrado');
    }

    const error =
      validateDuration(input.appointmentDurationMinutes) ??
      validateWorkingHours(input.workingHours);
    if (error) throw new BadRequestException(error);

    const settings: ProfessionalSettings = {
      professionalId,
      appointmentDurationMinutes: input.appointmentDurationMinutes,
      workingHours: input.workingHours,
    };
    await this.settings.save(actor.organizationId, settings);

    await this.audit.record(actor, {
      action: 'UPDATE',
      entity: 'ProfessionalSettings',
      entityId: professionalId,
    });
    return settings;
  }
}
