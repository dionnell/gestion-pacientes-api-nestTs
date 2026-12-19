import { ConflictException } from '@nestjs/common';
import { DateTime } from 'luxon';
import type { AuthenticatedUser } from '../../../common/auth/authenticated-user';
import type { Clock } from '../../../common/time/clock';
import { AuditTrail } from '../../audit/application/audit-trail.service';
import {
  AppointmentRepository,
  PatientDirectory,
  ProfessionalDirectory,
  ProfessionalSettingsRepository,
  TimeBlockRepository,
} from '../domain/agenda.repositories';
import { SlotTakenError } from '../domain/appointment';
import { CreateAppointmentsUseCase } from './create-appointments.use-case';

const actor: AuthenticatedUser = {
  id: 'prof-1',
  organizationId: 'org-1',
  role: 'ADMIN',
  profession: 'KINESIOLOGIST',
};

function nextMonday(): string {
  const now = DateTime.now()
    .setZone('America/Santiago')
    .startOf('day')
    .plus({ weeks: 2 });
  return now.plus({ days: (1 - now.weekday + 7) % 7 }).toFormat('yyyy-LL-dd');
}

function build(createMany: jest.Mock) {
  const appointments = {
    // El horario se ve libre al consultar...
    listBusyRanges: jest.fn().mockResolvedValue([]),
    createMany,
  } as unknown as AppointmentRepository;
  const blocks = {
    listBetween: jest.fn().mockResolvedValue([]),
  } as unknown as TimeBlockRepository;
  const settings = {
    find: jest.fn().mockResolvedValue(null),
  } as unknown as ProfessionalSettingsRepository;
  const professionals = {
    find: jest.fn().mockResolvedValue({
      id: 'prof-1',
      firstName: 'Ana',
      lastName: 'Pérez',
      profession: 'KINESIOLOGIST',
      role: 'ADMIN',
    }),
  } as unknown as ProfessionalDirectory;
  const patients = {
    find: jest.fn().mockResolvedValue({
      id: 'pat-1',
      firstName: 'Camila',
      lastName: 'Rojas',
      status: 'ACTIVE',
    }),
  } as unknown as PatientDirectory;
  const record = jest.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditTrail;
  const clock: Clock = { now: () => new Date() };

  return {
    useCase: new CreateAppointmentsUseCase(
      appointments,
      blocks,
      settings,
      professionals,
      patients,
      audit,
      clock,
    ),
    record,
  };
}

describe('CreateAppointmentsUseCase', () => {
  const input = {
    patientId: 'pat-1',
    professionalId: 'prof-1',
    date: nextMonday(),
    time: '10:00',
  };

  it('si otra persona ocupa el horario justo antes de guardar, responde conflicto y no audita', async () => {
    // ...pero la base de datos rechaza la cita (restricción anti solapamiento) porque alguien más la tomó antes.
    const createMany = jest.fn().mockRejectedValue(new SlotTakenError());
    const { useCase, record } = build(createMany);

    await expect(useCase.execute(actor, input)).rejects.toThrow(
      ConflictException,
    );
    await expect(useCase.execute(actor, input)).rejects.toThrow(
      'Otra persona acaba de ocupar ese horario',
    );
    expect(record).not.toHaveBeenCalled();
  });

  it('agenda y audita cuando el horario está libre', async () => {
    const created = [{ id: 'a1' }];
    const createMany = jest.fn().mockResolvedValue(created);
    const { useCase, record } = build(createMany);

    const result = await useCase.execute(actor, input);

    expect(result.created).toBe(created);
    expect(result.skipped).toEqual([]);
    expect(record).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({ action: 'CREATE', entity: 'Appointment' }),
    );
  });

  it('propaga los errores que no son de choque de horario', async () => {
    const { useCase } = build(
      jest.fn().mockRejectedValue(new Error('falló la base de datos')),
    );

    await expect(useCase.execute(actor, input)).rejects.toThrow(
      'falló la base de datos',
    );
  });
});
