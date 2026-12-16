import { Module } from '@nestjs/common';
import { CreateUserUseCase } from './application/create-user.use-case';
import { ListUsersUseCase } from './application/list-users.use-case';
import { SetUserActiveUseCase } from './application/set-user-active.use-case';
import { UserRepository } from './domain/user.repository';
import { PrismaUserRepository } from './infrastructure/prisma-user.repository';
import { UsersController } from './presentation/users.controller';

@Module({
  controllers: [UsersController],
  providers: [
    ListUsersUseCase,
    CreateUserUseCase,
    SetUserActiveUseCase,
    { provide: UserRepository, useClass: PrismaUserRepository },
  ],
})
export class UsersModule {}
