import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LogMailer } from './log-mailer.js';
import { MailPort } from './mail.port.js';
import { SmtpMailer } from './smtp-mailer.js';

export function createMailer(config: ConfigService): MailPort {
  const provider = config.get<string>('MAIL_PROVIDER') || 'log';
  if (provider === 'log') return new LogMailer(config.get('NODE_ENV') !== 'production');
  if (provider === 'smtp') {
    const user = config.getOrThrow<string>('SMTP_USER');
    return new SmtpMailer({
      host: config.getOrThrow<string>('SMTP_HOST'),
      port: Number(config.get('SMTP_PORT') || 465),
      user,
      password: config.getOrThrow<string>('SMTP_PASSWORD'),
      from: config.get<string>('MAIL_FROM') || user,
    });
  }
  throw new Error(`Unknown MAIL_PROVIDER: ${provider}`);
}

@Module({
  providers: [{ provide: MailPort, inject: [ConfigService], useFactory: createMailer }],
  exports: [MailPort],
})
export class MailModule {}
