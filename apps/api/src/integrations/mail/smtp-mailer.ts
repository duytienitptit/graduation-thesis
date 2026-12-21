import { createTransport, type Transporter } from 'nodemailer';
import { Mail, MailPort } from './mail.port.js';

export interface SmtpSettings {
  host: string;
  port: number;
  user: string;
  password: string;
  from: string;
}

const TIMEOUT_MS = 15_000;

/** Any SMTP account, such as Gmail with an app password. */
export class SmtpMailer extends MailPort {
  private readonly transport: Transporter;

  constructor(private readonly settings: SmtpSettings) {
    super();
    const { host, port, user, password } = settings;
    this.transport = createTransport({
      host,
      port,
      // 465 is encrypted from the start; 587 must switch to TLS before the password is sent.
      secure: port === 465,
      requireTLS: port === 587,
      auth: { user, pass: password },
      connectionTimeout: TIMEOUT_MS,
      greetingTimeout: TIMEOUT_MS,
      socketTimeout: TIMEOUT_MS,
    });
  }

  async send(mail: Mail) {
    await this.transport.sendMail({
      from: { name: 'FaxTech', address: this.settings.from },
      ...mail,
    });
  }
}
