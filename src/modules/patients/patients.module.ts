import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CreatePatientUseCase } from './application/create-patient.use-case';
import { GetPatientUseCase } from './application/get-patient.use-case';
import { ListPatientAuditUseCase } from './application/list-patient-audit.use-case';
import { RecordConsentUseCase } from './application/record-consent.use-case';
import { SearchPatientsUseCase } from './application/search-patients.use-case';
import { SetPatientStatusUseCase } from './application/set-patient-status.use-case';
import { UpdatePatientUseCase } from './application/update-patient.use-case';
import {
  ConsentRepository,
  PatientRepository,
} from './domain/patient.repository';
import { PrismaConsentRepository } from './infrastructure/prisma-consent.repository';
import { PrismaPatientRepository } from './infrastructure/prisma-patient.repository';
import { ConsentTemplatesController } from './presentation/consent-templates.controller';
import { PatientsController } from './presentation/patients.controller';

@Module({
  imports: [AuditModule],
  controllers: [PatientsController, ConsentTemplatesController],
  providers: [
    SearchPatientsUseCase,
    GetPatientUseCase,
    CreatePatientUseCase,
    UpdatePatientUseCase,
    SetPatientStatusUseCase,
    RecordConsentUseCase,
    ListPatientAuditUseCase,
    { provide: PatientRepository, useClass: PrismaPatientRepository },
    { provide: ConsentRepository, useClass: PrismaConsentRepository },
  ],
})
export class PatientsModule {}
