import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Controller, Get, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { Response } from 'supertest';
import { AppModule } from '../../app.module.js';
import { Role } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { Roles } from './auth.decorators.js';
import { hashPassword } from './password.js';

@Controller('probe')
class ProbeController {
  @Roles(Role.ADMIN)
  @Get('admin-only')
  adminOnly() {
    return { ok: true };
  }

  @Post('change')
  change() {
    return { ok: true };
  }
}

const PASSWORD = 'mat-khau-thu-nghiem';

describe('login', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const emails: string[] = [];

  const server = () => app.getHttpServer();
  const newEmail = () => {
    const email = `${crypto.randomUUID()}@login.test`;
    emails.push(email);
    return email;
  };

  /** The session token from Set-Cookie, as the browser would keep it. */
  function cookieToken(res: Response) {
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    const session = cookies.find((cookie) => cookie.startsWith('session='));
    return session?.split(';')[0].slice('session='.length) ?? null;
  }

  async function account(role: Role = Role.CUSTOMER, active = true) {
    const email = newEmail();
    await prisma.user.create({
      data: { email, name: 'Thử', role, active, passwordHash: await hashPassword(PASSWORD) },
    });
    return email;
  }

  const login = (email: string, password = PASSWORD) =>
    request(server()).post('/auth/login').send({ email, password });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await app.close();
  });

  it('logs in with email and password, in a cookie the page cannot read', async () => {
    const email = await account();
    const res = await login(email.toUpperCase()).expect(200);
    expect(res.body).toEqual({ id: expect.any(String), email, name: 'Thử', role: 'CUSTOMER' });
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0];
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);

    const token = cookieToken(res)!;
    await request(server()).get('/auth/me').set('Cookie', `session=${token}`).expect(200);
    await request(server())
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => expect(body.email).toBe(email));
  });

  it('stores only a hash of the token', async () => {
    const email = await account();
    const token = cookieToken(await login(email).expect(200))!;
    const sessions = await prisma.session.findMany({ where: { user: { email } } });
    expect(sessions).toHaveLength(1);
    expect(sessions[0].hash).not.toBe(token);
  });

  it('refuses a wrong password, an unknown email and a switched-off account alike', async () => {
    const email = await account();
    const off = await account(Role.CUSTOMER, false);
    for (const res of [
      await login(email, 'sai-mat-khau-roi'),
      await login(`${crypto.randomUUID()}@login.test`),
      await login(off),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('wrong-login');
      expect(cookieToken(res)).toBeNull();
    }
  });

  it('stops a session once the account is switched off', async () => {
    const email = await account();
    const token = cookieToken(await login(email).expect(200))!;
    await prisma.user.update({ where: { email }, data: { active: false } });
    await request(server()).get('/auth/me').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('never accepts an account without a password', async () => {
    const email = newEmail();
    await prisma.user.create({
      data: { email, name: 'Thử', role: Role.CUSTOMER, passwordHash: '!' },
    });
    await login(email, '!').expect(401);
  });

  it('registers a customer and logs them in', async () => {
    const email = newEmail();
    const res = await request(server())
      .post('/auth/register')
      .send({ name: '  Khách Mới ', email, password: PASSWORD, role: 'ADMIN' })
      .expect(201);
    expect(res.body).toMatchObject({ email, name: 'Khách Mới', role: 'CUSTOMER' });
    await request(server())
      .get('/auth/me')
      .set('Authorization', `Bearer ${cookieToken(res)}`)
      .expect(200);
  });

  it('refuses a taken email, a short password and a bad email', async () => {
    const email = await account();
    const register = (body: object) => request(server()).post('/auth/register').send(body);
    const taken = await register({ name: 'Ai Đó', email, password: PASSWORD }).expect(409);
    expect(taken.body.code).toBe('email-taken');
    await register({ name: 'Ai Đó', email: newEmail(), password: 'ngan' }).expect(400);
    await register({ name: 'Ai Đó', email: 'khong-phai-email', password: PASSWORD }).expect(400);
  });

  it('logs out only this session', async () => {
    const email = await account();
    const first = cookieToken(await login(email).expect(200))!;
    const second = cookieToken(await login(email).expect(200))!;
    await request(server())
      .post('/auth/logout')
      .set('Cookie', `session=${first}`)
      .expect(200)
      .expect((res) => expect(res.headers['set-cookie']?.[0]).toMatch(/^session=;/));
    await request(server()).get('/auth/me').set('Authorization', `Bearer ${first}`).expect(401);
    await request(server()).get('/auth/me').set('Authorization', `Bearer ${second}`).expect(200);
  });

  it('changes the password and ends every session', async () => {
    const email = await account();
    const first = cookieToken(await login(email).expect(200))!;
    const second = cookieToken(await login(email).expect(200))!;
    const change = (currentPassword: string) =>
      request(server())
        .post('/auth/password')
        .set('Authorization', `Bearer ${first}`)
        .send({ currentPassword, password: 'mat-khau-moi-hon' });

    const wrong = await change('khong-dung-dau').expect(403);
    expect(wrong.body.code).toBe('wrong-password');
    await change(PASSWORD).expect(200);

    for (const token of [first, second]) {
      await request(server()).get('/auth/me').set('Authorization', `Bearer ${token}`).expect(401);
    }
    await login(email).expect(401);
    await login(email, 'mat-khau-moi-hon').expect(200);
  });

  it('requires a valid session by default and keeps /health public', async () => {
    await request(server()).get('/auth/me').expect(401);
    await request(server()).get('/auth/me').set('Authorization', 'Bearer nonsense').expect(401);
    await request(server()).get('/auth/me').set('Cookie', 'session=nonsense').expect(401);
    await request(server()).get('/auth/me').set('Cookie', 'session=%E0%A4%A').expect(401);
    await request(server()).get('/health').expect(200);
  });

  it('enforces roles', async () => {
    const customer = cookieToken(await login(await account()).expect(200));
    const admin = cookieToken(await login(await account(Role.ADMIN)).expect(200));
    const probe = (token: string | null) =>
      request(server()).get('/probe/admin-only').set('Authorization', `Bearer ${token}`);
    await probe(customer).expect(403);
    await probe(admin).expect(200);
  });

  it("refuses changes sent from another site's page", async () => {
    const token = cookieToken(await login(await account()).expect(200));
    const change = (origin?: string) => {
      const req = request(server()).post('/probe/change').set('Cookie', `session=${token}`);
      return origin ? req.set('Origin', origin) : req;
    };
    const refused = await change('https://evil.example').expect(403);
    expect(refused.body.code).toBe('bad-origin');
    await change(process.env.WEB_ORIGIN).expect(201);
    await change().expect(201);
    // Reading is allowed from anywhere; CORS keeps other sites from seeing the answer.
    await request(server())
      .get('/auth/me')
      .set('Cookie', `session=${token}`)
      .set('Origin', 'https://evil.example')
      .expect(200);
  });

  // Last: it uses up this address's tries for the minute.
  it('limits login tries to 30 a minute', async () => {
    const email = await account();
    let status = 0;
    for (let tries = 0; tries < 40 && status !== 429; tries++) {
      status = (await login(email, 'doan-mat-khau-sai')).status;
    }
    expect(status).toBe(429);
    await login(email).expect(429);
  });
});
