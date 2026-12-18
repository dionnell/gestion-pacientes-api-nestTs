import { Injectable } from '@nestjs/common';
import {
  ProfessionalDirectory,
  ProfessionalSettingsRepository,
  type Professional,
} from '../domain/agenda.repositories';
import {
  defaultSettings,
  type ProfessionalSettings,
} from '../domain/professional-settings';

export interface ProfessionalWithSettings {
  professional: Professional;
  settings: ProfessionalSettings;
}

@Injectable()
export class ListProfessionalsUseCase {
  constructor(
    private readonly directory: ProfessionalDirectory,
    private readonly settings: ProfessionalSettingsRepository,
  ) {}

  async execute(organizationId: string): Promise<ProfessionalWithSettings[]> {
    const [professionals, saved] = await Promise.all([
      this.directory.list(organizationId),
      this.settings.listByOrganization(organizationId),
    ]);
    const byProfessional = new Map(saved.map((s) => [s.professionalId, s]));

    return professionals.map((professional) => ({
      professional,
      settings:
        byProfessional.get(professional.id) ?? defaultSettings(professional.id),
    }));
  }
}
