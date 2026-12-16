import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { CONSENT_TYPES, type ConsentType } from '../../domain/consent';

/** La versión no se envía: el servidor siempre registra la versión vigente. */
export class RecordConsentDto {
  @ApiProperty({ enum: CONSENT_TYPES })
  @IsIn(CONSENT_TYPES)
  type!: ConsentType;
}
