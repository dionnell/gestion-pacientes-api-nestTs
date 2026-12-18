import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import { CurrentUser } from '../../../common/auth/decorators/current-user.decorator';
import { ListProfessionalsUseCase } from '../application/list-professionals.use-case';
import {
  GetProfessionalSettingsUseCase,
  UpdateProfessionalSettingsUseCase,
} from '../application/professional-settings.use-cases';
import {
  ProfessionalResponseDto,
  SettingsResponseDto,
  toProfessionalResponse,
  toSettingsResponse,
} from './dto/agenda-response.dto';
import { UpdateSettingsDto, toWorkingHours } from './dto/settings.dto';

@ApiTags('agenda')
@ApiBearerAuth()
@Controller('professionals')
export class ProfessionalsController {
  constructor(
    private readonly listProfessionals: ListProfessionalsUseCase,
    private readonly getSettings: GetProfessionalSettingsUseCase,
    private readonly updateSettings: UpdateProfessionalSettingsUseCase,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'Profesionales de la organización con su duración de cita y horario',
  })
  @ApiOkResponse({ type: [ProfessionalResponseDto] })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ProfessionalResponseDto[]> {
    const items = await this.listProfessionals.execute(actor.organizationId);
    return items.map(toProfessionalResponse);
  }

  @Get(':id/settings')
  @ApiOperation({
    summary: 'Duración de las citas y horario de atención de un profesional',
  })
  @ApiOkResponse({ type: SettingsResponseDto })
  async get(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SettingsResponseDto> {
    return toSettingsResponse(
      await this.getSettings.execute(actor.organizationId, id),
    );
  }

  @Put(':id/settings')
  @ApiOperation({
    summary:
      'Configura la duración de las citas (mínimo 45 min) y el horario de atención',
  })
  @ApiOkResponse({ type: SettingsResponseDto })
  async update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSettingsDto,
  ): Promise<SettingsResponseDto> {
    const settings = await this.updateSettings.execute(actor, id, {
      appointmentDurationMinutes: dto.appointmentDurationMinutes,
      workingHours: toWorkingHours(dto.workingHours),
    });
    return toSettingsResponse(settings);
  }
}
