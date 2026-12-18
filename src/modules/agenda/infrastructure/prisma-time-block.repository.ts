import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { TimeBlockRepository } from '../domain/agenda.repositories';
import type { TimeRange } from '../domain/slot-rules';
import type { TimeBlock } from '../domain/time-block';

interface TimeBlockRow {
  id: string;
  professionalId: string | null;
  startsAt: Date;
  endsAt: Date;
  reason: string;
  professional: { firstName: string; lastName: string } | null;
}

const TIME_BLOCK_FIELDS = {
  id: true,
  professionalId: true,
  startsAt: true,
  endsAt: true,
  reason: true,
  professional: { select: { firstName: true, lastName: true } },
} as const;

function toBlock(row: TimeBlockRow): TimeBlock {
  return {
    id: row.id,
    professionalId: row.professionalId,
    professionalName: row.professional
      ? `${row.professional.firstName} ${row.professional.lastName}`
      : null,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    reason: row.reason,
  };
}

@Injectable()
export class PrismaTimeBlockRepository implements TimeBlockRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listBetween(
    organizationId: string,
    range: TimeRange,
    professionalId?: string,
  ): Promise<TimeBlock[]> {
    const rows: TimeBlockRow[] = await this.prisma
      .forTenant(organizationId)
      .timeBlock.findMany({
        where: {
          startsAt: { lt: range.endsAt },
          endsAt: { gt: range.startsAt },
          // De un profesional: sus bloqueos y los de toda la consulta.
          ...(professionalId && {
            OR: [{ professionalId: null }, { professionalId }],
          }),
        },
        orderBy: { startsAt: 'asc' },
        select: TIME_BLOCK_FIELDS,
      });
    return rows.map(toBlock);
  }

  async create(
    organizationId: string,
    data: {
      professionalId: string | null;
      startsAt: Date;
      endsAt: Date;
      reason: string;
    },
  ): Promise<TimeBlock> {
    const row: TimeBlockRow = await this.prisma
      .forTenant(organizationId)
      .timeBlock.create({
        data: { ...data, organizationId },
        select: TIME_BLOCK_FIELDS,
      });
    return toBlock(row);
  }

  async findById(
    organizationId: string,
    id: string,
  ): Promise<TimeBlock | null> {
    const row: TimeBlockRow | null = await this.prisma
      .forTenant(organizationId)
      .timeBlock.findFirst({ where: { id }, select: TIME_BLOCK_FIELDS });
    return row ? toBlock(row) : null;
  }

  async delete(organizationId: string, id: string): Promise<boolean> {
    const { count }: { count: number } = await this.prisma
      .forTenant(organizationId)
      .timeBlock.deleteMany({ where: { id } });
    return count > 0;
  }
}
