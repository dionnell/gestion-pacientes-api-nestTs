import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CreateAppointmentsUseCase } from './application/create-appointments.use-case';
import { GetAgendaUseCase } from './application/get-agenda.use-case';
import { ListProfessionalsUseCase } from './application/list-professionals.use-case';
import {
  CancelSeriesUseCase,
  RescheduleAppointmentUseCase,
  UpdateAppointmentStatusUseCase,
} from './application/manage-appointment.use-cases';
import {
  GetProfessionalSettingsUseCase,
  UpdateProfessionalSettingsUseCase,
} from './application/professional-settings.use-cases';
import {
  CreateTimeBlockUseCase,
  DeleteTimeBlockUseCase,
} from './application/time-blocks.use-cases';
import {
  AppointmentRepository,
  PatientDirectory,
  ProfessionalDirectory,
  ProfessionalSettingsRepository,
  TimeBlockRepository,
} from './domain/agenda.repositories';
import { PrismaAppointmentRepository } from './infrastructure/prisma-appointment.repository';
import {
  PrismaPatientDirectory,
  PrismaProfessionalDirectory,
} from './infrastructure/prisma-directories';
import { PrismaProfessionalSettingsRepository } from './infrastructure/prisma-professional-settings.repository';
import { PrismaTimeBlockRepository } from './infrastructure/prisma-time-block.repository';
import { AgendaController } from './presentation/agenda.controller';
import { AppointmentsController } from './presentation/appointments.controller';
import { ProfessionalsController } from './presentation/professionals.controller';
import { TimeBlocksController } from './presentation/time-blocks.controller';

@Module({
  imports: [AuditModule],
  controllers: [
    AgendaController,
    AppointmentsController,
    TimeBlocksController,
    ProfessionalsController,
  ],
  providers: [
    GetAgendaUseCase,
    CreateAppointmentsUseCase,
    UpdateAppointmentStatusUseCase,
    RescheduleAppointmentUseCase,
    CancelSeriesUseCase,
    CreateTimeBlockUseCase,
    DeleteTimeBlockUseCase,
    ListProfessionalsUseCase,
    GetProfessionalSettingsUseCase,
    UpdateProfessionalSettingsUseCase,
    { provide: AppointmentRepository, useClass: PrismaAppointmentRepository },
    { provide: TimeBlockRepository, useClass: PrismaTimeBlockRepository },
    {
      provide: ProfessionalSettingsRepository,
      useClass: PrismaProfessionalSettingsRepository,
    },
    { provide: ProfessionalDirectory, useClass: PrismaProfessionalDirectory },
    { provide: PatientDirectory, useClass: PrismaPatientDirectory },
  ],
})
export class AgendaModule {}
