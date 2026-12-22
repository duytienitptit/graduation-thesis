import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';

type Person = { id: string; token: string; designerId?: string };

/** Taking a waiting task on the web (owner's choice, 2026-11-28). */
describe('taking a task on the web', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let customer: Person;
  const userIds: string[] = [];

  const server = () => app.getHttpServer();
  const as = (who: Person) => ['Authorization', `Bearer ${who.token}`] as const;
  const take = (who: Person, taskId: string) =>
    request(server())
      .post(`/tasks/${taskId}/take`)
      .set(...as(who))
      .send({ text: 'Mình sẽ hỗ trợ bạn.' });
  const myTasks = async (who: Person) =>
    (
      await request(server())
        .get('/designers/me/tasks')
        .set(...as(who))
        .expect(200)
    ).body;

  async function person(role: Role, state?: 'FREE' | 'BUSY' | 'PAUSED'): Promise<Person> {
    const email = `${crypto.randomUUID()}@tasks-take.test`;
    const user = await prisma.user.create({
      data: {
        passwordHash: NO_PASSWORD,
        email,
        name: `Người ${role}`,
        role,
        ...(state ? { designer: { create: { state } } } : {}),
      },
      include: { designer: true },
    });
    userIds.push(user.id);
    return { id: user.id, designerId: user.designer?.id, token: (await loginAs(app, email)).token };
  }

  /** A waiting task made directly; the customer's side has its own tests. */
  async function waitingTask() {
    const session = await prisma.designSession.create({
      data: {
        customerId: customer.id,
        status: 'DESIGNER',
        specSnapshot: {
          product: { id: 'printed-shirt', name: 'Áo in hình', shirtType: 'PRINTED' },
          colour: { id: 'black', name: 'Đen', hex: '#000000' },
          material: { id: 'cotton', name: 'Cotton 100%' },
          size: 'M',
          quantity: 2,
        },
      },
    });
    const file = await prisma.fileObject.create({
      data: {
        ownerId: customer.id,
        storageKey: `test/${crypto.randomUUID()}.png`,
        mimeType: 'image/png',
        size: 1,
        purpose: 'AI_IMAGE',
        status: 'READY',
      },
    });
    const version = await prisma.designVersion.create({
      data: { sessionId: session.id, fileId: file.id, source: 'AI' },
    });
    const task = await prisma.task.create({
      data: {
        sessionId: session.id,
        customerId: customer.id,
        requirement: 'Làm con mèo to hơn',
        referenceVersionId: version.id,
      },
    });
    return task;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    customer = await person(Role.CUSTOMER);
  });

  afterAll(async () => {
    const mine = { customerId: { in: userIds } };
    await prisma.taskMessage.deleteMany({ where: { task: mine } });
    await prisma.task.deleteMany({ where: mine });
    await prisma.designVersion.deleteMany({ where: { session: mine } });
    await prisma.designSession.deleteMany({ where: mine });
    await prisma.fileObject.deleteMany({ where: { ownerId: { in: userIds } } });
    await prisma.designerProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('lists waiting tasks to every designer, newest first, with the reference image', async () => {
    const designer = await person(Role.DESIGNER, 'PAUSED');
    const first = await waitingTask();
    const second = await waitingTask();

    const { waiting } = await myTasks(designer);
    const ids = waiting.map((row: { id: string }) => row.id);
    expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id));
    expect(waiting.find((row: { id: string }) => row.id === first.id)).toMatchObject({
      productName: 'Áo in hình',
      colourName: 'Đen',
      customerName: 'Người CUSTOMER',
      requirement: 'Làm con mèo to hơn',
      viewLabel: null,
      imageUrl: expect.any(String),
    });
  });

  it('gives the task to the first designer and tells every designer', async () => {
    const taker = await person(Role.DESIGNER, 'FREE');
    const other = await person(Role.DESIGNER, 'FREE');
    const task = await waitingTask();
    const emit = jest.spyOn(app.get(RealtimeGateway), 'emitToRole');

    await take(taker, task.id).expect(200);
    expect(await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({
      status: 'ASSIGNED',
      designerId: taker.designerId,
    });
    expect(
      (await prisma.designerProfile.findUniqueOrThrow({ where: { id: taker.designerId } })).state,
    ).toBe('BUSY');
    expect(emit).toHaveBeenCalledWith(Role.DESIGNER, 'design.queue', {});
    emit.mockRestore();

    const mine = await myTasks(taker);
    expect(mine.current.map((row: { id: string }) => row.id)).toEqual([task.id]);
    expect(mine.waiting.map((row: { id: string }) => row.id)).not.toContain(task.id);

    const late = await take(other, task.id).expect(409);
    expect(late.body.code).toBe('already-taken');
  });

  it('commits exactly one first reply and leaves the other designer free', async () => {
    const task = await waitingTask();
    const people = await Promise.all([
      person(Role.DESIGNER, 'FREE'),
      person(Role.DESIGNER, 'FREE'),
    ]);
    const reply = (who: Person, text: string) =>
      request(server())
        .post(`/tasks/${task.id}/take`)
        .set(...as(who))
        .send({ text });
    await reply(people[0], '  ').expect(400);
    await request(server())
      .post(`/tasks/${task.id}/take`)
      .set(...as(people[0]))
      .expect(400);
    const results = await Promise.all(people.map((who, i) => reply(who, ` Chào bạn ${i} `)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const i = results.findIndex((r) => r.status === 200);
    expect(await prisma.taskMessage.findMany({ where: { taskId: task.id } })).toMatchObject([
      { senderId: people[i].id, kind: 'TEXT', text: `Chào bạn ${i}` },
    ]);
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).designerId).toBe(
      people[i].designerId,
    );
    expect(
      (await prisma.designerProfile.findUniqueOrThrow({ where: { id: people[1 - i].designerId } }))
        .state,
    ).toBe('FREE');
  });

  it('refuses a paused designer, and anyone who is not a designer', async () => {
    const paused = await person(Role.DESIGNER, 'PAUSED');
    const task = await waitingTask();
    expect((await take(paused, task.id).expect(409)).body.code).toBe('designer-paused');
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).status).toBe(
      'WAITING',
    );

    await take(customer, task.id).expect(403);
    await take(paused, crypto.randomUUID()).expect(409);
  });
});
