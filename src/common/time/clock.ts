import { Global, Injectable, Module } from '@nestjs/common';

/**
 * Reloj de la aplicación. Los casos de uso lo piden en lugar de llamar a
 * `new Date()`, así los tests pueden fijar "qué hora es" (por ejemplo, las 17:00).
 */
export abstract class Clock {
  abstract now(): Date;
}

@Injectable()
export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}

@Global()
@Module({
  providers: [{ provide: Clock, useClass: SystemClock }],
  exports: [Clock],
})
export class ClockModule {}
