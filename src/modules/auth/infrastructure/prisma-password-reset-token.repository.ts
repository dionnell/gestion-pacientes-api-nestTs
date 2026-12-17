import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { PasswordResetTokenRepository } from '../domain/password-reset-token.repository';

@Injectable()
export class PrismaPasswordResetTokenRepository implements PasswordResetTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.prisma.passwordResetToken.create({ data: input });
  }

  async hasRecentRequest(userId: string, since: Date): Promise<boolean> {
    const count: number = await this.prisma.passwordResetToken.count({
      where: { userId, createdAt: { gte: since } },
    });
    return count > 0;
  }

  async invalidateAllForUser(userId: string): Promise<void> {
    await this.prisma.passwordResetToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: new Date() },
    });
  }

  async claim(
    tokenHash: string,
    now: Date,
  ): Promise<{ userId: string } | null> {
    const row: { id: string; userId: string } | null =
      await this.prisma.passwordResetToken.findFirst({
        where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
        select: { id: true, userId: true },
      });
    if (!row) return null;

    // Solo gana quien logre marcarlo como usado primero.
    const { count }: { count: number } =
      await this.prisma.passwordResetToken.updateMany({
        where: { id: row.id, usedAt: null },
        data: { usedAt: now },
      });
    return count === 1 ? { userId: row.userId } : null;
  }
}
