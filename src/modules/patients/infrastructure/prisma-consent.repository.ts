import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import type {
  ConsentType,
  NewConsent,
  PatientConsent,
} from '../domain/consent';
import { ConsentRepository } from '../domain/patient.repository';

interface ConsentRow {
  id: string;
  type: ConsentType;
  version: string;
  acceptedAt: Date;
  recordedBy: { firstName: string; lastName: string } | null;
}

@Injectable()
export class PrismaConsentRepository implements ConsentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listByPatient(
    organizationId: string,
    patientId: string,
  ): Promise<PatientConsent[]> {
    const rows: ConsentRow[] = await this.prisma
      .forTenant(organizationId)
      .consent.findMany({
        where: { patientId },
        orderBy: { acceptedAt: 'desc' },
        select: {
          id: true,
          type: true,
          version: true,
          acceptedAt: true,
          recordedBy: { select: { firstName: true, lastName: true } },
        },
      });

    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      version: row.version,
      acceptedAt: row.acceptedAt,
      recordedBy: row.recordedBy
        ? `${row.recordedBy.firstName} ${row.recordedBy.lastName}`
        : null,
    }));
  }

  async record(
    organizationId: string,
    patientId: string,
    recordedById: string,
    consents: NewConsent[],
  ): Promise<void> {
    await this.prisma.forTenant(organizationId).consent.createMany({
      data: consents.map((consent) => ({
        organizationId,
        patientId,
        recordedById,
        type: consent.type,
        version: consent.version,
        acceptedAt: consent.acceptedAt,
      })),
    });
  }
}
