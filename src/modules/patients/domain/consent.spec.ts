import { computeConsentStatus, type PatientConsent } from './consent';

const consent = (
  type: PatientConsent['type'],
  version: string,
  acceptedAt: string,
): PatientConsent => ({
  id: `${type}-${version}`,
  type,
  version,
  acceptedAt: new Date(acceptedAt),
  recordedBy: null,
});

describe('computeConsentStatus', () => {
  it('marca MISSING lo que nunca se aceptó', () => {
    const status = computeConsentStatus([]);

    expect(status.map((s) => s.state)).toEqual(['MISSING', 'MISSING']);
  });

  it('marca VALID cuando aceptó la versión vigente', () => {
    const status = computeConsentStatus([
      consent('INFORMED_TREATMENT', '1.0', '2026-01-10T10:00:00Z'),
    ]);

    expect(status.find((s) => s.type === 'INFORMED_TREATMENT')).toMatchObject({
      state: 'VALID',
      acceptedVersion: '1.0',
    });
  });

  it('marca OUTDATED cuando solo aceptó una versión anterior', () => {
    const status = computeConsentStatus([
      consent('DATA_PROCESSING', '0.9', '2025-06-01T10:00:00Z'),
    ]);

    expect(status.find((s) => s.type === 'DATA_PROCESSING')).toMatchObject({
      state: 'OUTDATED',
      acceptedVersion: '0.9',
      currentVersion: '1.0',
    });
  });

  it('usa la aceptación más reciente', () => {
    const status = computeConsentStatus([
      consent('DATA_PROCESSING', '0.9', '2025-06-01T10:00:00Z'),
      consent('DATA_PROCESSING', '1.0', '2026-02-01T10:00:00Z'),
    ]);

    expect(status.find((s) => s.type === 'DATA_PROCESSING')?.state).toBe(
      'VALID',
    );
  });
});
