import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CONSENT_TYPES } from '../domain/consent';
import { CONSENT_TEMPLATES } from '../domain/consent-templates';
import { ConsentTemplateResponseDto } from './dto/patient-response.dto';

@ApiTags('patients')
@ApiBearerAuth()
@Controller('consent-templates')
export class ConsentTemplatesController {
  @Get()
  @ApiOperation({ summary: 'Textos y versión vigente de los consentimientos' })
  @ApiOkResponse({ type: [ConsentTemplateResponseDto] })
  list(): ConsentTemplateResponseDto[] {
    return CONSENT_TYPES.map((type) => ({ type, ...CONSENT_TEMPLATES[type] }));
  }
}
