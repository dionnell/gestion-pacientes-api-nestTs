import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { CurrentUser } from '../../../common/auth/decorators/current-user.decorator';
import { GetAgendaUseCase } from '../application/get-agenda.use-case';
import { AgendaQueryDto } from './dto/agenda-query.dto';
import { AgendaResponseDto, toAgendaResponse } from './dto/agenda-response.dto';

@ApiTags('agenda')
@ApiBearerAuth()
@Controller('agenda')
export class AgendaController {
  constructor(private readonly getAgenda: GetAgendaUseCase) {}

  @Get()
  @ApiOperation({
    summary:
      'Citas y bloqueos de un rango de fechas (hora de Chile, máximo 42 días)',
    description: 'Un profesional solo puede ver su propia agenda.',
  })
  @ApiOkResponse({ type: AgendaResponseDto })
  async get(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: AgendaQueryDto,
  ): Promise<AgendaResponseDto> {
    return toAgendaResponse(await this.getAgenda.execute(actor, query));
  }
}
