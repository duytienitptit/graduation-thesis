import { afterAll, afterEach, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { Role } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RealtimeGateway } from '../../realtime/realtime.gateway.js';
import { loginAs } from '../../testing/login.js';
import { hashPassword } from '../auth/password.js';
import { MailPort } from '../mail/mail.port.js';

const OLD = 'mat-khau-da-quen';
const NEW = 'mat-khau-vua-dat';

describe('forgotten password', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const userIds: string[] = [];

  const server = () => app.getHttpServer();
  const forgot = (email: string) => request(server()).post('/auth/password/forgot').send({ email });
  const reset = (token: string, password = NEW) =>
    request(server()).post('/auth/password/reset').send({ token, password });
  const login = (email: string, password: string) =>
    request(server()).post('/auth/login').send({ email, password });

  async function account(active = true) {
    const email = `${crypto.randomUUID()}@reset.test`;
    const user = await prisma.user.create({
      data: {
        email,
        name: 'Thử',
        role: Role.CUSTOMER,
        active,
        passwordHash: await hashPassword(OLD),
      },
    });
    userIds.push(user.id);
    return { id: user.id, email };
  }

  const watchMail = () => jest.spyOn(app.get(MailPort), 'send').mockResolvedValue();

  /** Asks for a link and reads the token out of the email, as the customer would. */
  async function linkFor(email: string) {
    const send = watchMail();
    await forgot(email).expect(200);
    const mail = send.mock.calls.at(-1)![0];
    expect(mail.to).toBe(email);
    return mail.text.match(/\/login\/reset#([0-9a-f]{64})$/m)![1];
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('sets a new password from the emailed link and logs the account out everywhere', async () => {
    const { id, email } = await account();
    const { token: session } = await loginAs(app, email);
    const disconnect = jest.spyOn(app.get(RealtimeGateway), 'disconnectUser');
    const token = await linkFor(email);

    await login(email, OLD).expect(200);
    await reset(token).expect(200);

    await request(server()).get('/auth/me').set('Authorization', `Bearer ${session}`).expect(401);
    expect(disconnect).toHaveBeenCalledWith(id);
    await login(email, OLD).expect(401);
    await login(email, NEW).expect(200);
  });

  it('stores only the hash of a link', async () => {
    const { id, email } = await account();
    const token = await linkFor(email);
    const [link] = await prisma.passwordReset.findMany({ where: { userId: id } });
    expect(link.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(link.hash).not.toBe(token);
  });

  it('uses a link once, and drops the other links of the account with it', async () => {
    const { email } = await account();
    const first = await linkFor(email);
    const second = await linkFor(email);

    const answers = await Promise.all([reset(first), reset(first)]);
    expect(answers.map((res) => res.status).sort()).toEqual([200, 400]);
    const used = await reset(first).expect(400);
    expect(used.body.code).toBe('bad-reset-link');
    await reset(second).expect(400);
  });

  it('refuses an expired link, an unknown one, a short password and a switched-off account', async () => {
    const { id, email } = await account();
    const token = await linkFor(email);
    await reset('0'.repeat(64)).expect(400);
    await reset(token, 'ngan').expect(400);

    await prisma.user.update({ where: { id }, data: { active: false } });
    await reset(token).expect(400);
    await prisma.user.update({ where: { id }, data: { active: true } });

    await prisma.passwordReset.updateMany({
      where: { userId: id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await reset(token).expect(400);
    expect(expired.body.code).toBe('bad-reset-link');
    await login(email, OLD).expect(200);
  });

  it('answers the same without sending for an unknown or switched-off account', async () => {
    const send = watchMail();
    const off = await account(false);
    const known = await account();
    const bodies = [];
    for (const email of [`${crypto.randomUUID()}@reset.test`, off.email, known.email]) {
      bodies.push((await forgot(email).expect(200)).body);
    }
    expect(bodies).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(send.mock.calls.map(([mail]) => mail.to)).toEqual([known.email]);
    await forgot('khong-phai-email').expect(400);
  });

  it('sends at most three working links, whatever the case of the email', async () => {
    const send = watchMail();
    const { email } = await account();
    for (let i = 0; i < 5; i++) await forgot(email.toUpperCase()).expect(200);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('answers as usual when the mail server fails', async () => {
    jest.spyOn(app.get(MailPort), 'send').mockRejectedValue(new Error('no mail server'));
    await forgot((await account()).email).expect(200);
  });

  it('drops a waiting link when the password changes on the account page', async () => {
    const { email } = await account();
    const token = await linkFor(email);
    const { token: session } = await loginAs(app, email);
    await request(server())
      .post('/auth/password')
      .set('Authorization', `Bearer ${session}`)
      .send({ currentPassword: OLD, password: NEW })
      .expect(200);
    await reset(token).expect(400);
  });
});
