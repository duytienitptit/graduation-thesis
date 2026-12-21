import { Logger } from '@nestjs/common';
import { Mail, MailPort } from './mail.port.js';

/** Sends nothing: the email goes to the API's log, where a developer opens its link. */
export class LogMailer extends MailPort {
  private readonly logger = new Logger(LogMailer.name);

  /** `showText` is off in production: a log that holds a working link lets its reader in. */
  constructor(private readonly showText: boolean) {
    super();
  }

  async send(mail: Mail) {
    if (this.showText) this.logger.log(`Email to ${mail.to}: ${mail.subject}\n${mail.text}`);
    else this.logger.warn('An email was not sent: set MAIL_PROVIDER=smtp and the SMTP_ values');
  }
}
