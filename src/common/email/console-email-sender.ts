import { Logger } from '@nestjs/common';
import { EmailMessage, EmailSender } from './email-sender';

/**
 * Sustituto cuando no hay proveedor de correo configurado.
 * En desarrollo muestra el correo en la consola (útil para probar el enlace).
 * En producción NO imprime el contenido: tendría enlaces de recuperación en los logs.
 */
export class ConsoleEmailSender implements EmailSender {
  private readonly logger = new Logger(ConsoleEmailSender.name);

  constructor(private readonly isProduction: boolean) {}

  send(message: EmailMessage): Promise<void> {
    if (this.isProduction) {
      this.logger.warn(
        'RESEND_API_KEY no está configurada: el correo no se envió.',
      );
    } else {
      this.logger.log(
        `Correo (modo desarrollo) para ${message.to}\nAsunto: ${message.subject}\n${message.text}`,
      );
    }
    return Promise.resolve();
  }
}
