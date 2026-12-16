import { CONSENT_TEMPLATES } from './consent-templates';

export const CONSENT_TYPES = ['INFORMED_TREATMENT', 'DATA_PROCESSING'] as const;
export type ConsentType = (typeof CONSENT_TYPES)[number];

export interface PatientConsent {
  id: string;
  type: ConsentType;
  version: string;
  acceptedAt: Date;
  /** Nombre de quien registró la aceptación. */
  recordedBy: string | null;
}

export interface NewConsent {
  type: ConsentType;
  version: string;
  acceptedAt: Date;
}

/**
 * VALID: aceptó la versión vigente. OUTDATED: aceptó una versión anterior
 * (hay que pedirlo de nuevo). MISSING: nunca lo aceptó.
 */
export type ConsentState = 'VALID' | 'OUTDATED' | 'MISSING';

export interface ConsentStatus {
  type: ConsentType;
  state: ConsentState;
  currentVersion: string;
  acceptedVersion: string | null;
  acceptedAt: Date | null;
}

/** Estado de cada tipo de consentimiento según el último aceptado. */
export function computeConsentStatus(
  consents: PatientConsent[],
): ConsentStatus[] {
  return CONSENT_TYPES.map((type) => {
    const currentVersion = CONSENT_TEMPLATES[type].version;
    const latest = consents
      .filter((consent) => consent.type === type)
      .sort((a, b) => b.acceptedAt.getTime() - a.acceptedAt.getTime())[0];

    if (!latest) {
      return {
        type,
        state: 'MISSING',
        currentVersion,
        acceptedVersion: null,
        acceptedAt: null,
      };
    }
    return {
      type,
      state: latest.version === currentVersion ? 'VALID' : 'OUTDATED',
      currentVersion,
      acceptedVersion: latest.version,
      acceptedAt: latest.acceptedAt,
    };
  });
}
