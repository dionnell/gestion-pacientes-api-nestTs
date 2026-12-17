import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from '../../config/env.validation';
import { ConsoleEmailSender } from './console-email-sender';
import { EmailSender } from './email-sender';
import { ResendEmailSender } from './resend-email-sender';

@Global()
@Module({
  providers: [
    {
      provide: EmailSender,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): EmailSender => {
        const apiKey = config.get('RESEND_API_KEY', { infer: true });
        return apiKey
          ? new ResendEmailSender(
              apiKey,
              config.get('EMAIL_FROM', { infer: true }),
            )
          : new ConsoleEmailSender(
              config.get('NODE_ENV', { infer: true }) === 'production',
            );
      },
    },
  ],
  exports: [EmailSender],
})
export class EmailModule {}
