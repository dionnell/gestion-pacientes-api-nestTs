export const USER_ROLES = ['ADMIN', 'PROFESSIONAL', 'SECRETARY'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const PROFESSION_TYPES = ['KINESIOLOGIST', 'PSYCHOLOGIST'] as const;
export type ProfessionType = (typeof PROFESSION_TYPES)[number];
