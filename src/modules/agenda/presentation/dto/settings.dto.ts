import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsObject } from 'class-validator';
import { WEEKDAYS, type WorkingHours } from '../../domain/working-hours';

export class UpdateSettingsDto {
  @ApiProperty({
    minimum: 45,
    maximum: 240,
    description: 'Duración de las citas (mínimo 45, en tramos de 5)',
  })
  @IsInt()
  appointmentDurationMinutes!: number;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    example: { '1': { start: '10:00', end: '18:00' }, '6': null, '7': null },
    description:
      'Horario de atención por día (1 = lunes ... 7 = domingo). null = sin atención',
  })
  @IsObject()
  workingHours!: Record<string, unknown>;
}

/** Convierte el objeto recibido en un horario; lo mal formado queda inválido y lo rechaza el caso de uso. */
export function toWorkingHours(raw: Record<string, unknown>): WorkingHours {
  const hours = {} as WorkingHours;
  for (const weekday of WEEKDAYS) {
    const day = raw[String(weekday)];
    if (day === null || day === undefined) {
      hours[weekday] = null;
    } else {
      const { start, end } = day as { start?: unknown; end?: unknown };
      hours[weekday] = {
        start: typeof start === 'string' ? start : '',
        end: typeof end === 'string' ? end : '',
      };
    }
  }
  return hours;
}
