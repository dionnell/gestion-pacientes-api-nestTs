import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { AuditEvent } from '../../../audit/domain/audit-entry';
import type { PatientDetail } from '../../application/get-patient.use-case';
import {
  CONSENT_TYPES,
  type ConsentState,
  type ConsentType,
} from '../../domain/consent';
import type { Page, Patient, PatientStatus } from '../../domain/patient';

export class PatientResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
  @ApiPropertyOptional({ nullable: true }) email!: string | null;
  @ApiPropertyOptional({ nullable: true }) phone!: string | null;
  @ApiPropertyOptional({ nullable: true, example: '1990-05-21' })
  birthDate!: string | null;
  @ApiPropertyOptional({ nullable: true }) reasonForVisit!: string | null;
  @ApiProperty({ enum: ['ACTIVE', 'ARCHIVED'] }) status!: PatientStatus;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
}

export class PaginatedPatientsDto {
  @ApiProperty({ type: [PatientResponseDto] }) items!: PatientResponseDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

export class ConsentResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: CONSENT_TYPES }) type!: ConsentType;
  @ApiProperty() version!: string;
  @ApiProperty() acceptedAt!: string;
  @ApiPropertyOptional({ nullable: true }) recordedBy!: string | null;
}

export class ConsentStatusDto {
  @ApiProperty({ enum: CONSENT_TYPES }) type!: ConsentType;
  @ApiProperty({ enum: ['VALID', 'OUTDATED', 'MISSING'] }) state!: ConsentState;
  @ApiProperty() currentVersion!: string;
  @ApiPropertyOptional({ nullable: true }) acceptedVersion!: string | null;
  @ApiPropertyOptional({ nullable: true }) acceptedAt!: string | null;
}

export class PatientDetailResponseDto extends PatientResponseDto {
  @ApiProperty({ type: [ConsentResponseDto] }) consents!: ConsentResponseDto[];
  @ApiProperty({ type: [ConsentStatusDto] }) consentStatus!: ConsentStatusDto[];
}

export class AuditEventResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() action!: string;
  @ApiProperty() createdAt!: string;
  @ApiPropertyOptional({ nullable: true }) userName!: string | null;
  @ApiPropertyOptional({
    nullable: true,
    type: 'object',
    additionalProperties: true,
  })
  metadata!: Record<string, string | string[]> | null;
}

export class ConsentTemplateResponseDto {
  @ApiProperty({ enum: CONSENT_TYPES }) type!: ConsentType;
  @ApiProperty() version!: string;
  @ApiProperty() title!: string;
  @ApiProperty() text!: string;
}

export function toPatientResponse(patient: Patient): PatientResponseDto {
  return {
    ...patient,
    createdAt: patient.createdAt.toISOString(),
    updatedAt: patient.updatedAt.toISOString(),
  };
}

export function toPaginatedPatients(page: Page<Patient>): PaginatedPatientsDto {
  return { ...page, items: page.items.map(toPatientResponse) };
}

export function toPatientDetailResponse(
  detail: PatientDetail,
): PatientDetailResponseDto {
  return {
    ...toPatientResponse(detail.patient),
    consents: detail.consents.map((consent) => ({
      ...consent,
      acceptedAt: consent.acceptedAt.toISOString(),
    })),
    consentStatus: detail.consentStatus.map((status) => ({
      ...status,
      acceptedAt: status.acceptedAt ? status.acceptedAt.toISOString() : null,
    })),
  };
}

export function toAuditEventResponse(event: AuditEvent): AuditEventResponseDto {
  return {
    id: event.id,
    action: event.action,
    createdAt: event.createdAt.toISOString(),
    userName: event.userName,
    metadata: event.metadata,
  };
}
