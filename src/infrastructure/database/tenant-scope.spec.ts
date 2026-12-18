import { applyTenantScope } from './tenant-scope';

const ORG = 'org-a';

describe('applyTenantScope', () => {
  it('agrega organizationId al filtro de las lecturas', () => {
    const result = applyTenantScope(
      'Patient',
      'findMany',
      { where: { status: 'ACTIVE' } },
      ORG,
    );

    expect(result.where).toEqual({ status: 'ACTIVE', organizationId: ORG });
  });

  it('crea el filtro aunque la consulta no traiga where', () => {
    const result = applyTenantScope('User', 'findMany', undefined, ORG);

    expect(result.where).toEqual({ organizationId: ORG });
  });

  it('no permite que un where pise el organizationId activo', () => {
    const result = applyTenantScope(
      'Patient',
      'findFirst',
      { where: { organizationId: 'org-b' } },
      ORG,
    );

    expect(result.where).toEqual({ organizationId: ORG });
  });

  it('acota update y delete por id a la organización', () => {
    const update = applyTenantScope(
      'Patient',
      'update',
      { where: { id: '1' }, data: {} },
      ORG,
    );
    const remove = applyTenantScope(
      'Patient',
      'delete',
      { where: { id: '1' } },
      ORG,
    );

    expect(update.where).toEqual({ id: '1', organizationId: ORG });
    expect(remove.where).toEqual({ id: '1', organizationId: ORG });
  });

  it('asigna organizationId al crear', () => {
    const result = applyTenantScope(
      'Patient',
      'create',
      { data: { firstName: 'Ana' } },
      ORG,
    );

    expect(result.data).toEqual({ firstName: 'Ana', organizationId: ORG });
  });

  it('asigna organizationId a cada registro en createMany', () => {
    const result = applyTenantScope(
      'Patient',
      'createMany',
      { data: [{ firstName: 'Ana' }, { firstName: 'Luis' }] },
      ORG,
    );

    expect(result.data).toEqual([
      { firstName: 'Ana', organizationId: ORG },
      { firstName: 'Luis', organizationId: ORG },
    ]);
  });

  it('rechaza crear datos para otra organización', () => {
    expect(() =>
      applyTenantScope(
        'Patient',
        'create',
        { data: { organizationId: 'org-b' } },
        ORG,
      ),
    ).toThrow();
    expect(() =>
      applyTenantScope(
        'Patient',
        'create',
        { data: { organization: { connect: { id: 'org-b' } } } },
        ORG,
      ),
    ).toThrow();
  });

  it('acota también la configuración de agenda y los bloqueos', () => {
    for (const model of ['ProfessionalSettings', 'TimeBlock']) {
      const result = applyTenantScope(model, 'findMany', {}, ORG);

      expect(result.where).toEqual({ organizationId: ORG });
    }
  });

  it('rechaza operaciones que no puede acotar (upsert)', () => {
    expect(() =>
      applyTenantScope(
        'Patient',
        'upsert',
        { where: {}, create: {}, update: {} },
        ORG,
      ),
    ).toThrow();
  });

  it('no toca los modelos que no pertenecen a una organización', () => {
    const args = { where: { tokenHash: 'abc' } };

    expect(applyTenantScope('RefreshToken', 'findUnique', args, ORG)).toEqual(
      args,
    );
  });
});
