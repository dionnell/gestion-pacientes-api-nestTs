import { localToUtc } from '../../../common/time/clinic-time';
import {
  findSlotViolation,
  type SlotContext,
  type TimeRange,
} from './slot-rules';
import { defaultWorkingHours } from './working-hours';

// Jueves 17 de diciembre de 2026, 12:00 hora de Chile.
const NOW = localToUtc('2026-12-17', '12:00') as Date;

const slot = (date: string, start: string, end: string): TimeRange => ({
  startsAt: localToUtc(date, start) as Date,
  endsAt: localToUtc(date, end) as Date,
});

const context = (overrides: Partial<SlotContext> = {}): SlotContext => ({
  now: NOW,
  workingHours: defaultWorkingHours(),
  busy: [],
  blocks: [],
  ...overrides,
});

describe('findSlotViolation', () => {
  it('acepta un horario libre dentro del horario de atención (10:00 a 18:00)', () => {
    expect(
      findSlotViolation(slot('2026-12-18', '10:00', '10:45'), context()),
    ).toBeNull();
    expect(
      findSlotViolation(slot('2026-12-18', '17:15', '18:00'), context()),
    ).toBeNull();
  });

  it('rechaza lo que empieza antes de las 10:00 o termina después de las 18:00', () => {
    expect(
      findSlotViolation(slot('2026-12-18', '09:15', '10:00'), context()),
    ).toBe('OUTSIDE_HOURS');
    expect(
      findSlotViolation(slot('2026-12-18', '17:30', '18:15'), context()),
    ).toBe('OUTSIDE_HOURS');
  });

  it('rechaza los días sin atención (sábado y domingo)', () => {
    expect(
      findSlotViolation(slot('2026-12-19', '11:00', '11:45'), context()),
    ).toBe('OUTSIDE_HOURS');
    expect(
      findSlotViolation(slot('2026-12-20', '11:00', '11:45'), context()),
    ).toBe('OUTSIDE_HOURS');
  });

  it('respeta un horario distinto configurado por el profesional', () => {
    const hours = defaultWorkingHours();
    hours[5] = { start: '14:00', end: '19:00' };

    expect(
      findSlotViolation(
        slot('2026-12-18', '18:00', '18:45'),
        context({ workingHours: hours }),
      ),
    ).toBeNull();
    expect(
      findSlotViolation(
        slot('2026-12-18', '10:00', '10:45'),
        context({ workingHours: hours }),
      ),
    ).toBe('OUTSIDE_HOURS');
  });

  it('rechaza el choque con otra cita, pero no si solo se tocan los bordes', () => {
    const busy = [slot('2026-12-18', '10:00', '10:45')];

    expect(
      findSlotViolation(
        slot('2026-12-18', '10:30', '11:15'),
        context({ busy }),
      ),
    ).toBe('OVERLAP');
    expect(
      findSlotViolation(
        slot('2026-12-18', '09:30', '10:15'),
        context({ busy }),
      ),
    ).toBe('OUTSIDE_HOURS');
    expect(
      findSlotViolation(
        slot('2026-12-18', '10:45', '11:30'),
        context({ busy }),
      ),
    ).toBeNull();
  });

  it('rechaza los horarios bloqueados', () => {
    const blocks = [slot('2026-12-18', '13:00', '14:00')];

    expect(
      findSlotViolation(
        slot('2026-12-18', '13:15', '14:00'),
        context({ blocks }),
      ),
    ).toBe('BLOCKED');
    expect(
      findSlotViolation(
        slot('2026-12-18', '14:00', '14:45'),
        context({ blocks }),
      ),
    ).toBeNull();
  });

  it('rechaza todo lo que empiece antes de la hora actual, aunque sea hoy', () => {
    // Ahora son las 12:00 del jueves 17.
    expect(
      findSlotViolation(slot('2026-12-16', '10:00', '10:45'), context()),
    ).toBe('PAST');
    expect(
      findSlotViolation(slot('2026-12-17', '10:00', '10:45'), context()),
    ).toBe('PAST');
    expect(
      findSlotViolation(slot('2026-12-17', '11:55', '12:40'), context()),
    ).toBe('PAST');
  });

  it('la cita debe ser posterior a la hora actual: justo a esa hora tampoco', () => {
    expect(
      findSlotViolation(slot('2026-12-17', '12:00', '12:45'), context()),
    ).toBe('PAST');
    expect(
      findSlotViolation(slot('2026-12-17', '12:05', '12:50'), context()),
    ).toBeNull();
  });

  it('con las 17:00, las 16:59 no se pueden agendar pero las 17:05 sí', () => {
    const at17 = context({ now: localToUtc('2026-12-18', '17:00') as Date });

    expect(findSlotViolation(slot('2026-12-18', '16:55', '17:40'), at17)).toBe(
      'PAST',
    );
    expect(findSlotViolation(slot('2026-12-18', '17:00', '17:45'), at17)).toBe(
      'PAST',
    );
    expect(
      findSlotViolation(slot('2026-12-18', '17:05', '17:50'), at17),
    ).toBeNull();
  });

  it('un segundo después de la hora en punto ya cuenta como pasado', () => {
    const justAfter = new Date(
      (localToUtc('2026-12-18', '17:00') as Date).getTime() + 1000,
    );

    expect(
      findSlotViolation(
        slot('2026-12-18', '17:00', '17:45'),
        context({ now: justAfter }),
      ),
    ).toBe('PAST');
  });
});
