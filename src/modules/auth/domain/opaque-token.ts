import { createHash, randomBytes } from 'node:crypto';

/** Token aleatorio imposible de adivinar. Es lo que viaja en la cookie. */
export function generateOpaqueToken(): string {
  return randomBytes(48).toString('base64url');
}

/** En la base de datos solo se guarda el hash, nunca el token. */
export function hashOpaqueToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
