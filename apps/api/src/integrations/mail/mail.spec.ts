import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createServer, type AddressInfo, type Server } from 'node:net';
import { LogMailer } from './log-mailer.js';
import { createMailer } from './mail.module.js';

const MAIL = { to: 'khach@mail.test', subject: 'Đặt lại mật khẩu', text: 'Link: abc#123' };

/** Only the given values; ConfigService would otherwise also read the environment. */
const config = (values: Record<string, string>) =>
  ({
    get: (key: string) => values[key],
    getOrThrow: (key: string) => {
      if (!values[key]) throw new Error(`Missing ${key}`);
      return values[key];
    },
  }) as unknown as ConfigService;

/** A mail server that takes any login and keeps what it was told. */
async function fakeSmtp() {
  const lines: string[] = [];
  const server = createServer((socket) => {
    let inData = false;
    let rest = '';
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      const parts = (rest + chunk.toString()).split('\r\n');
      rest = parts.pop()!;
      for (const line of parts) {
        lines.push(line);
        if (inData) {
          if (line !== '.') continue;
          inData = false;
          socket.write('250 queued\r\n');
        } else if (line.startsWith('EHLO')) socket.write('250-test\r\n250 AUTH PLAIN\r\n');
        else if (line.startsWith('AUTH')) socket.write('235 ok\r\n');
        else if (line === 'DATA') {
          inData = true;
          socket.write('354 go\r\n');
        } else socket.write('250 ok\r\n');
      }
    });
    socket.on('error', () => undefined);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { server, lines, port: (server.address() as AddressInfo).port };
}

describe('mail', () => {
  let server: Server | undefined;

  afterEach(() => {
    jest.restoreAllMocks();
    server?.close();
    server = undefined;
  });

  it('writes to the log by default, without the text in production', async () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockReturnValue();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockReturnValue();
    const mailer = createMailer(config({}));
    expect(mailer).toBeInstanceOf(LogMailer);
    await mailer.send(MAIL);
    expect(log.mock.calls[0][0]).toContain(MAIL.text);

    log.mockClear();
    await createMailer(config({ NODE_ENV: 'production' })).send(MAIL);
    expect(log).not.toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain('abc#123');
  });

  it('sends over SMTP with the configured account', async () => {
    const smtp = await fakeSmtp();
    server = smtp.server;
    await createMailer(
      config({
        MAIL_PROVIDER: 'smtp',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(smtp.port),
        SMTP_USER: 'shop@mail.test',
        SMTP_PASSWORD: 'khoa-thu',
      }),
    ).send(MAIL);
    const auth = Buffer.from('\0shop@mail.test\0khoa-thu').toString('base64');
    expect(smtp.lines).toContain(`AUTH PLAIN ${auth}`);
    expect(smtp.lines).toContain('From: FaxTech <shop@mail.test>');
    expect(smtp.lines).toContain(`To: ${MAIL.to}`);
    expect(smtp.lines).toContain(MAIL.text);
  });

  it('stops at start when the settings are incomplete or unknown', () => {
    expect(() => createMailer(config({ MAIL_PROVIDER: 'smtp' }))).toThrow('SMTP_USER');
    expect(() => createMailer(config({ MAIL_PROVIDER: 'other' }))).toThrow('other');
  });
});
