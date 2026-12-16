import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { CurrentUser } from '../../../common/auth/decorators/current-user.decorator';
import { Roles } from '../../../common/auth/decorators/roles.decorator';
import { CreateUserUseCase } from '../application/create-user.use-case';
import { ListUsersUseCase } from '../application/list-users.use-case';
import { SetUserActiveUseCase } from '../application/set-user-active.use-case';
import { CreateUserDto } from './dto/create-user.dto';
import { UserResponseDto, toUserResponse } from './dto/user-response.dto';

/** Gestión de usuarios de la organización: solo para administradores. */
@ApiTags('users')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('users')
export class UsersController {
  constructor(
    private readonly listUsers: ListUsersUseCase,
    private readonly createUser: CreateUserUseCase,
    private readonly setUserActive: SetUserActiveUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Usuarios de mi organización' })
  @ApiOkResponse({ type: [UserResponseDto] })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponseDto[]> {
    const users = await this.listUsers.execute(actor.organizationId);
    return users.map(toUserResponse);
  }

  @Post()
  @ApiOperation({ summary: 'Crea un profesional, secretaría o administrador' })
  @ApiCreatedResponse({ type: UserResponseDto })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateUserDto,
  ): Promise<UserResponseDto> {
    return toUserResponse(
      await this.createUser.execute(actor.organizationId, dto),
    );
  }

  @Patch(':id/deactivate')
  @HttpCode(200)
  @ApiOperation({ summary: 'Desactiva a un usuario (no puede iniciar sesión)' })
  async deactivate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserResponseDto> {
    return this.changeActive(actor, id, false);
  }

  @Patch(':id/activate')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reactiva a un usuario' })
  async activate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserResponseDto> {
    return this.changeActive(actor, id, true);
  }

  private async changeActive(
    actor: AuthenticatedUser,
    userId: string,
    isActive: boolean,
  ): Promise<UserResponseDto> {
    const user = await this.setUserActive.execute({
      organizationId: actor.organizationId,
      actorId: actor.id,
      userId,
      isActive,
    });
    return toUserResponse(user);
  }
}
