export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Puerto: envío de correos. Nunca incluir información clínica en los mensajes. */
export abstract class EmailSender {
  abstract send(message: EmailMessage): Promise<void>;
}
