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

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET debe tener al menos 32 caracteres'),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  // En producción con front y API en dominios distintos (Vercel + Render) usar "none".
  // Correo (Resend). Sin RESEND_API_KEY no se envían correos reales.
  RESEND_API_KEY: z
    .string()
    .optional()
    .transform((value) => value?.trim() || undefined),
  EMAIL_FROM: z.string().min(3).default('Pacientes <onboarding@resend.dev>'),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  // Solo para tests: desactiva el límite de peticiones.
  DISABLE_RATE_LIMIT: z.enum(['true', 'false']).default('false'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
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
