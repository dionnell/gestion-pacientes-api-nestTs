import type { ProfessionType, UserRole } from '../domain/user-role';

export interface AccessTokenPayload {
  sub: string; // id del usuario
  org: string; // id de la organización
  role: UserRole;
  prof: ProfessionType | null;
}

/** Puerto: emisión y verificación del access token (la implementación usa JWT). */
export abstract class AccessTokenService {
  abstract sign(payload: AccessTokenPayload): Promise<string>;
  abstract verify(token: string): Promise<AccessTokenPayload>;
}
