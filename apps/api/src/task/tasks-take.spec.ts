import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';
import { TaskDispatchService } from './task-dispatch.service.js';
import { TaskNoticeSender } from './task-notice-sender.js';

type Person = { id: string; token: string; designerId?: string };

/** Taking a waiting task on the web, beside the Telegram button (owner's choice, 2026-11-28). */
describe('taking a task on the web', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let customer: Person;
  const markTaken = jest.fn(async (..._args: unknown[]) => undefined);
  const userIds: string[] = [];

  const server = () => app.getHttpServer();
  const as = (who: Person) => ['Authorization', `Bearer ${who.token}`] as const;
  const take = (who: Person, taskId: string) =>
    request(server()).post(`/tasks/${taskId}/take`).set(...as(who));
  const myTasks = async (who: Person) =>
    (await request(server()).get('/designers/me/tasks').set(...as(who)).expect(200)).body;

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
  async function waitingTask(notifiedDesigners: Person[] = []) {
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
    for (const designer of notifiedDesigners) {
      await prisma.taskNotice.create({
        data: { taskId: task.id, designerId: designer.designerId!, dayKey: 'test-day' },
      });
    }
    return task;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TaskDispatchService)
      .useValue({ dispatch: async () => undefined })
      .overrideProvider(TaskNoticeSender)
      .useValue({ canReach: () => false, send: async () => null, markTaken, messageWaiting: async () => {} })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    customer = await person(Role.CUSTOMER);
  });

  beforeEach(() => {
    markTaken.mockClear();
  });

  afterAll(async () => {
    const mine = { customerId: { in: userIds } };
    await prisma.taskMessage.deleteMany({ where: { task: mine } });
    await prisma.taskNotice.deleteMany({ where: { task: mine } });
    await prisma.task.deleteMany({ where: mine });
    await prisma.designVersion.deleteMany({ where: { session: mine } });
    await prisma.designSession.deleteMany({ where: mine });
    await prisma.fileObject.deleteMany({ where: { ownerId: { in: userIds } } });
    await prisma.designerProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('lists waiting tasks to every designer, oldest first, with the reference image', async () => {
    const designer = await person(Role.DESIGNER, 'PAUSED');
    const first = await waitingTask();
    const second = await waitingTask();

    const { waiting } = await myTasks(designer);
    const ids = waiting.map((row: { id: string }) => row.id);
    expect(ids.indexOf(first.id)).toBeLessThan(ids.indexOf(second.id));
    expect(waiting.find((row: { id: string }) => row.id === first.id)).toMatchObject({
      productName: 'Áo in hình',
      colourName: 'Đen',
      customerName: 'Người CUSTOMER',
      requirement: 'Làm con mèo to hơn',
      viewLabel: null,
      imageUrl: expect.any(String),
    });
  });

  it('gives the task to the first designer and ends every Telegram message for it', async () => {
    const taker = await person(Role.DESIGNER, 'FREE');
    const other = await person(Role.DESIGNER, 'FREE');
    const task = await waitingTask([taker, other]);
    const emit = jest.spyOn(app.get(RealtimeGateway), 'emitToRole');

    await take(taker, task.id).expect(200);
    expect(await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({
      status: 'ASSIGNED',
      designerId: taker.designerId,
    });
    expect((await prisma.designerProfile.findUniqueOrThrow({ where: { id: taker.designerId } })).state).toBe(
      'BUSY',
    );
    // The taker's own message loses its button too, since it was not pressed.
    const [, notices] = markTaken.mock.calls[0] as [unknown, { id: string }[]];
    expect(notices).toHaveLength(2);
    expect(emit).toHaveBeenCalledWith(Role.DESIGNER, 'design.queue', {});
    emit.mockRestore();

    const mine = await myTasks(taker);
    expect(mine.current.id).toBe(task.id);
    expect(mine.waiting.map((row: { id: string }) => row.id)).not.toContain(task.id);

    const late = await take(other, task.id).expect(409);
    expect(late.body.code).toBe('already-taken');
  });

  it('refuses a designer who is busy or paused, and anyone who is not a designer', async () => {
    const paused = await person(Role.DESIGNER, 'PAUSED');
    const task = await waitingTask();
    expect((await take(paused, task.id).expect(409)).body.code).toBe('designer-busy');
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).status).toBe('WAITING');

    await take(customer, task.id).expect(403);
    await take(paused, crypto.randomUUID()).expect(409);
  });
});
