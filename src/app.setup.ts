import { INestApplication, ValidationPipe } from '@nestjs/common';

export const API_PREFIX = 'api';

/**
 * Configuración compartida entre la app real (main.ts) y los tests e2e,
 * para que ambos se comporten igual.
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks();
}
