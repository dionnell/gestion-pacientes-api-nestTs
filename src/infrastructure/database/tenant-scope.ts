/**
 * Aislamiento por organización aplicado de forma central.
 *
 * `PrismaService.forTenant(organizationId)` devuelve un cliente que pasa TODAS
 * las operaciones sobre modelos de negocio por esta función: agrega
 * `organizationId` a los filtros y a los datos creados. Si una operación no se
 * puede acotar con seguridad (por ejemplo `upsert`), se rechaza.
 */

/** Modelos que llevan la columna organization_id. */
export const TENANT_MODELS: ReadonlySet<string> = new Set([
  'User',
  'Patient',
  'Consent',
  'Appointment',
  'SessionNote',
  'TreatmentGoal',
  'Indication',
  'AuditLog',
  'ProfessionalSettings',
  'TimeBlock',
]);

const FILTERED_OPERATIONS: ReadonlySet<string> = new Set([
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'findUnique',
  'findUniqueOrThrow',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'delete',
  'deleteMany',
]);

type Args = Record<string, unknown>;

function scopeData(data: unknown, organizationId: string): unknown {
  if (Array.isArray(data)) {
    return data.map((item) => scopeData(item, organizationId));
  }
  const record = (data ?? {}) as Args;
  if ('organization' in record) {
    throw new Error(
      'No se puede indicar la organización manualmente en un cliente acotado',
    );
  }
  if ('organizationId' in record && record.organizationId !== organizationId) {
    throw new Error('organizationId no coincide con la organización activa');
  }
  return { ...record, organizationId };
}

export function applyTenantScope(
  model: string,
  operation: string,
  args: unknown,
  organizationId: string,
): Args {
  const current = (args ?? {}) as Args;

  if (!TENANT_MODELS.has(model)) return current;

  if (FILTERED_OPERATIONS.has(operation)) {
    return {
      ...current,
      where: { ...(current.where as Args | undefined), organizationId },
    };
  }

  if (
    operation === 'create' ||
    operation === 'createMany' ||
    operation === 'createManyAndReturn'
  ) {
    return { ...current, data: scopeData(current.data, organizationId) };
  }

  // Fail closed: cualquier operación no contemplada (upsert, etc.) se rechaza.
  throw new Error(
    `La operación "${operation}" sobre ${model} no está permitida en un cliente acotado a una organización`,
  );
}
