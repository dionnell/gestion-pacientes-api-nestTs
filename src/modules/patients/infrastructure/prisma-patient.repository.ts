import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import type {
  NewPatient,
  Page,
  Patient,
  PatientChanges,
  PatientSearch,
  PatientStatus,
} from '../domain/patient';
import { PatientRepository } from '../domain/patient.repository';

interface PatientRow {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  birthDate: Date | null;
  reasonForVisit: string | null;
  status: PatientStatus;
  createdAt: Date;
  updatedAt: Date;
}

const PATIENT_FIELDS = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  birthDate: true,
  reasonForVisit: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

const MAX_SEARCH_TERMS = 5;

function toPatient(row: PatientRow): Patient {
  return {
    ...row,
    // La columna es de tipo date: se entrega como YYYY-MM-DD, sin zona horaria.
    birthDate: row.birthDate ? row.birthDate.toISOString().slice(0, 10) : null,
  };
}

function toDate(value: string | null): Date | null {
  return value === null ? null : new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class PrismaPatientRepository implements PatientRepository {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    organizationId: string,
    query: PatientSearch,
  ): Promise<Page<Patient>> {
    const tenant = this.prisma.forTenant(organizationId);

    // Cada palabra debe aparecer en el nombre, apellido, correo o teléfono.
    const terms = (query.search ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, MAX_SEARCH_TERMS);

    const where = {
      ...(query.status !== 'ALL' && { status: query.status }),
      ...(terms.length > 0 && {
        AND: terms.map((term) => ({
          OR: [
            { firstName: { contains: term, mode: 'insensitive' as const } },
            { lastName: { contains: term, mode: 'insensitive' as const } },
            { email: { contains: term, mode: 'insensitive' as const } },
            { phone: { contains: term } },
          ],
        })),
      }),
    };

    const [rows, total]: [PatientRow[], number] = await Promise.all([
      tenant.patient.findMany({
        where,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: PATIENT_FIELDS,
      }),
      tenant.patient.count({ where }),
    ]);

    return {
      items: rows.map(toPatient),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async findById(organizationId: string, id: string): Promise<Patient | null> {
    const row: PatientRow | null = await this.prisma
      .forTenant(organizationId)
      .patient.findFirst({ where: { id }, select: PATIENT_FIELDS });
    return row ? toPatient(row) : null;
  }

  async create(organizationId: string, data: NewPatient): Promise<Patient> {
    const row: PatientRow = await this.prisma
      .forTenant(organizationId)
      .patient.create({
        data: {
          ...data,
          birthDate: toDate(data.birthDate),
          organizationId,
        },
        select: PATIENT_FIELDS,
      });
    return toPatient(row);
  }

  async update(
    organizationId: string,
    id: string,
    changes: PatientChanges,
  ): Promise<Patient | null> {
    const tenant = this.prisma.forTenant(organizationId);
    const { birthDate, ...rest } = changes;

    const { count }: { count: number } = await tenant.patient.updateMany({
      where: { id },
      data: {
        ...rest,
        ...(birthDate !== undefined && { birthDate: toDate(birthDate) }),
      },
    });
    if (count === 0) return null;

    return this.findById(organizationId, id);
  }

  async setStatus(
    organizationId: string,
    id: string,
    status: PatientStatus,
  ): Promise<Patient | null> {
    const tenant = this.prisma.forTenant(organizationId);

    const { count }: { count: number } = await tenant.patient.updateMany({
      where: { id },
      data: { status },
    });
    if (count === 0) return null;

    return this.findById(organizationId, id);
  }
}
