import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { CurrentUser } from '../../../common/auth/decorators/current-user.decorator';
import {
  CreateTimeBlockUseCase,
  DeleteTimeBlockUseCase,
} from '../application/time-blocks.use-cases';
import {
  CreateTimeBlockResponseDto,
  toCreateTimeBlockResponse,
} from './dto/agenda-response.dto';
import { CreateTimeBlockDto } from './dto/time-block.dto';

@ApiTags('agenda')
@ApiBearerAuth()
@Controller('time-blocks')
export class TimeBlocksController {
  constructor(
    private readonly createBlock: CreateTimeBlockUseCase,
    private readonly deleteBlock: DeleteTimeBlockUseCase,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Bloquea un horario (vacaciones, reunión, feriado o cierre)',
    description:
      'Sin professionalId bloquea a toda la consulta (administración o secretaría).',
  })
  @ApiCreatedResponse({ type: CreateTimeBlockResponseDto })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateTimeBlockDto,
  ): Promise<CreateTimeBlockResponseDto> {
    return toCreateTimeBlockResponse(
      await this.createBlock.execute(actor, dto),
    );
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Quita un bloqueo' })
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.deleteBlock.execute(actor, id);
  }
}
