export const AUDIT_ACTIONS = [
  'READ',
  'CREATE',
  'UPDATE',
  'ARCHIVE',
  'RESTORE',
  'CONSENT',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/**
 * Datos extra del evento. Nunca guardar contenido clínico aquí:
 * solo nombres de campos o tipos (por ejemplo, qué campos se editaron).
 */
export type AuditMetadata = Record<string, string | string[]>;

export interface NewAuditEntry {
  userId: string | null;
  action: AuditAction;
  entity: string;
  entityId: string;
  metadata?: AuditMetadata;
}

export interface AuditEvent {
  id: string;
  action: AuditAction;
  createdAt: Date;
  metadata: AuditMetadata | null;
  /** Nombre de quien realizó la acción (null si el usuario ya no existe). */
  userName: string | null;
}
