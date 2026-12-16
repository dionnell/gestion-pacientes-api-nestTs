import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AccountRepository } from '../domain/account.repository';
import { SessionUser, toSessionUser } from '../domain/session';

@Injectable()
export class GetProfileUseCase {
  constructor(private readonly accounts: AccountRepository) {}

  async execute(userId: string): Promise<SessionUser> {
    const account = await this.accounts.findById(userId);
    if (!account || !account.isActive) throw new UnauthorizedException();
    return toSessionUser(account);
  }
}
