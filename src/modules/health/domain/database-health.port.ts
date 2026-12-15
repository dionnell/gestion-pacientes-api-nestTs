/**
 * Puerto: lo que el dominio necesita saber de la base de datos.
 * La implementación concreta (Prisma) vive en infrastructure/.
 */
export abstract class DatabaseHealthPort {
  abstract isReachable(): Promise<boolean>;
}
