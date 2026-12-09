import { afterAll, afterEach, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';
import { TICKET_EVENT } from './tickets.service.js';

type Person = { id: string; token: string };

describe('support tickets', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let customer: Person;
  let designer: Person;
  let admin: Person;
  const userIds: string[] = [];

  const server = () => app.getHttpServer();
  const as = (who: Person) => ['Authorization', `Bearer ${who.token}`] as const;

  async function person(role: Role): Promise<Person> {
    const email = `${crypto.randomUUID()}@support.test`;
    const user = await prisma.user.create({
      data: { passwordHash: NO_PASSWORD, email, name: `Người ${role}`, role },
    });
    userIds.push(user.id);
    return { id: user.id, token: (await loginAs(app, email)).token };
  }

  const write = (
    who: Person,
    body: object = { subject: 'Áo bị lỗi in', body: 'Chữ ở lưng bị nhòe.' },
  ) =>
    request(server())
      .post('/tickets')
      .set(...as(who))
      .send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    customer = await person(Role.CUSTOMER);
    designer = await person(Role.DESIGNER);
    admin = await person(Role.ADMIN);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.ticket.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('lets any user write, and tells the admins', async () => {
    const toRole = jest.spyOn(app.get(RealtimeGateway), 'emitToRole');
    const res = await write(customer).expect(201);
    expect(res.body).toMatchObject({ status: 'OPEN', subject: 'Áo bị lỗi in', response: null });
    expect(toRole).toHaveBeenCalledWith(Role.ADMIN, TICKET_EVENT, {
      ticketId: res.body.id,
      status: 'OPEN',
    });
    await write(designer).expect(201);
    await write(customer, { subject: 'Hi', body: 'Chữ ở lưng bị nhòe.' }).expect(400);
    await request(server()).post('/tickets').send({ subject: 'Áo', body: 'Lỗi' }).expect(401);
  });

  it('shows users their own tickets and admins all of them, with the sender', async () => {
    const mine = (await write(customer).expect(201)).body;
    const theirs = (await write(designer).expect(201)).body;

    const own = (
      await request(server())
        .get('/tickets')
        .set(...as(customer))
        .expect(200)
    ).body;
    expect(own.map((t: { id: string }) => t.id)).toContain(mine.id);
    expect(own.map((t: { id: string }) => t.id)).not.toContain(theirs.id);

    const all = (
      await request(server())
        .get('/tickets')
        .set(...as(admin))
        .expect(200)
    ).body;
    expect(all.find((t: { id: string }) => t.id === theirs.id).user).toMatchObject({
      id: designer.id,
      role: 'DESIGNER',
    });
  });

  it('lets an admin answer, records it and tells the sender', async () => {
    const ticket = (await write(customer).expect(201)).body;
    const toUser = jest.spyOn(app.get(RealtimeGateway), 'emitToUser');
    const answer = { status: 'RESOLVED', response: 'Xưởng sẽ in lại áo cho bạn.' };

    await request(server())
      .patch(`/tickets/${ticket.id}`)
      .set(...as(customer))
      .send(answer)
      .expect(403);
    const res = await request(server())
      .patch(`/tickets/${ticket.id}`)
      .set(...as(admin))
      .send(answer)
      .expect(200);
    expect(res.body).toMatchObject(answer);
    expect(toUser).toHaveBeenCalledWith(customer.id, TICKET_EVENT, {
      ticketId: ticket.id,
      status: 'RESOLVED',
    });
    expect(
      await prisma.auditLog.count({ where: { entityId: ticket.id, action: 'TICKET_ANSWERED' } }),
    ).toBe(1);

    await request(server())
      .patch(`/tickets/${crypto.randomUUID()}`)
      .set(...as(admin))
      .send(answer)
      .expect(404);
  });
});
