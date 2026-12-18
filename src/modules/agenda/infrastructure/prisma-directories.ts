import { Injectable } from '@nestjs/common';
import type {
  ProfessionType,
  UserRole,
} from '../../../common/domain/user-role';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import {
  PatientDirectory,
  ProfessionalDirectory,
  type PatientSummary,
  type Professional,
} from '../domain/agenda.repositories';

interface ProfessionalRow {
  id: string;
  firstName: string;
  lastName: string;
  profession: ProfessionType | null;
  role: UserRole;
}

const PROFESSIONAL_FIELDS = {
  id: true,
  firstName: true,
  lastName: true,
  profession: true,
  role: true,
} as const;

function toProfessional(row: ProfessionalRow): Professional | null {
  return row.profession ? { ...row, profession: row.profession } : null;
}

@Injectable()
export class PrismaProfessionalDirectory implements ProfessionalDirectory {
  constructor(private readonly prisma: PrismaService) {}

  async list(organizationId: string): Promise<Professional[]> {
    const rows: ProfessionalRow[] = await this.prisma
      .forTenant(organizationId)
      .user.findMany({
        where: { isActive: true, profession: { not: null } },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        select: PROFESSIONAL_FIELDS,
      });
    return rows
      .map(toProfessional)
      .filter((p): p is Professional => p !== null);
  }

  async find(organizationId: string, id: string): Promise<Professional | null> {
    const row: ProfessionalRow | null = await this.prisma
      .forTenant(organizationId)
      .user.findFirst({
        where: { id, isActive: true, profession: { not: null } },
        select: PROFESSIONAL_FIELDS,
      });
    return row ? toProfessional(row) : null;
  }
}

/** Datos mínimos del paciente que necesita la agenda (no depende del módulo de pacientes). */
@Injectable()
export class PrismaPatientDirectory implements PatientDirectory {
  constructor(private readonly prisma: PrismaService) {}

  async find(
    organizationId: string,
    id: string,
  ): Promise<PatientSummary | null> {
    const row: PatientSummary | null = await this.prisma
      .forTenant(organizationId)
      .patient.findFirst({
        where: { id },
        select: { id: true, firstName: true, lastName: true, status: true },
      });
    return row;
  }
}
