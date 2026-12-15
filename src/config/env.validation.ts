import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL es obligatoria (URL pooled de Neon)'),
  DIRECT_URL: z.string().min(1).optional(),
  FRONTEND_URL: z.url('FRONTEND_URL debe ser una URL válida'),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Valida las variables de entorno al iniciar la app.
 * Si falta alguna, la API no arranca y muestra qué corregir.
 */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(
      `Variables de entorno inválidas:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
