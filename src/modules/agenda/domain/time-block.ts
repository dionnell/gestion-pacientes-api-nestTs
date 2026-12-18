export interface TimeBlock {
  id: string;
  /** null = bloquea a toda la consulta (feriado, cierre) */
  professionalId: string | null;
  professionalName: string | null;
  startsAt: Date;
  endsAt: Date;
  reason: string;
}
