import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
import { CreatePatientUseCase } from '../application/create-patient.use-case';
import { GetPatientUseCase } from '../application/get-patient.use-case';
import { ListPatientAuditUseCase } from '../application/list-patient-audit.use-case';
import { RecordConsentUseCase } from '../application/record-consent.use-case';
import { SearchPatientsUseCase } from '../application/search-patients.use-case';
import { SetPatientStatusUseCase } from '../application/set-patient-status.use-case';
import { UpdatePatientUseCase } from '../application/update-patient.use-case';
import { CreatePatientDto } from './dto/create-patient.dto';
import {
  AuditEventResponseDto,
  PaginatedPatientsDto,
  PatientDetailResponseDto,
  PatientResponseDto,
  toAuditEventResponse,
  toPaginatedPatients,
  toPatientDetailResponse,
  toPatientResponse,
} from './dto/patient-response.dto';
import { RecordConsentDto } from './dto/record-consent.dto';
import { SearchPatientsQueryDto } from './dto/search-patients-query.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';

@ApiTags('patients')
@ApiBearerAuth()
@Roles('ADMIN', 'PROFESSIONAL', 'SECRETARY')
@Controller('patients')
export class PatientsController {
  constructor(
    private readonly searchPatients: SearchPatientsUseCase,
    private readonly getPatient: GetPatientUseCase,
    private readonly createPatient: CreatePatientUseCase,
    private readonly updatePatient: UpdatePatientUseCase,
    private readonly setPatientStatus: SetPatientStatusUseCase,
    private readonly recordConsent: RecordConsentUseCase,
    private readonly listPatientAudit: ListPatientAuditUseCase,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Busca pacientes (nombre, apellido, correo o teléfono)',
  })
  @ApiOkResponse({ type: PaginatedPatientsDto })
  async search(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: SearchPatientsQueryDto,
  ): Promise<PaginatedPatientsDto> {
    return toPaginatedPatients(
      await this.searchPatients.execute(actor.organizationId, query),
    );
  }

  @Post()
  @ApiOperation({
    summary: 'Registra un paciente (y los consentimientos que aceptó)',
  })
  @ApiCreatedResponse({ type: PatientResponseDto })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreatePatientDto,
  ): Promise<PatientResponseDto> {
    return toPatientResponse(await this.createPatient.execute(actor, dto));
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Ficha del paciente con sus consentimientos (queda auditado)',
  })
  @ApiOkResponse({ type: PatientDetailResponseDto })
  async get(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PatientDetailResponseDto> {
    return toPatientDetailResponse(await this.getPatient.execute(actor, id));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edita los datos del paciente' })
  @ApiOkResponse({ type: PatientResponseDto })
  async update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePatientDto,
  ): Promise<PatientResponseDto> {
    return toPatientResponse(await this.updatePatient.execute(actor, id, dto));
  }

  @Post(':id/archive')
  @Roles('ADMIN', 'PROFESSIONAL')
  @HttpCode(200)
  @ApiOperation({ summary: 'Archiva al paciente (no se borra)' })
  @ApiOkResponse({ type: PatientResponseDto })
  async archive(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PatientResponseDto> {
    return toPatientResponse(
      await this.setPatientStatus.execute(actor, id, 'ARCHIVED'),
    );
  }

  @Post(':id/restore')
  @Roles('ADMIN', 'PROFESSIONAL')
  @HttpCode(200)
  @ApiOperation({ summary: 'Restaura a un paciente archivado' })
  @ApiOkResponse({ type: PatientResponseDto })
  async restore(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PatientResponseDto> {
    return toPatientResponse(
      await this.setPatientStatus.execute(actor, id, 'ACTIVE'),
    );
  }

  @Post(':id/consents')
  @ApiOperation({
    summary:
      'Registra que el paciente aceptó la versión vigente de un consentimiento',
  })
  @ApiCreatedResponse({ description: 'Consentimiento registrado' })
  async addConsent(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordConsentDto,
  ): Promise<void> {
    await this.recordConsent.execute(actor, id, dto.type);
  }

  @Get(':id/audit')
  @Roles('ADMIN')
  @ApiOperation({
    summary:
      'Historial de accesos y cambios de la ficha (solo administradores)',
  })
  @ApiOkResponse({ type: [AuditEventResponseDto] })
  async audit(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AuditEventResponseDto[]> {
    const events = await this.listPatientAudit.execute(
      actor.organizationId,
      id,
    );
    return events.map(toAuditEventResponse);
  }
}
