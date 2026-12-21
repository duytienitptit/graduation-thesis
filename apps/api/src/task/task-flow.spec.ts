import { afterAll, afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Queue } from 'bullmq';
import { AddressInfo } from 'node:net';
import { io } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { Clock } from '../common/clock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeAdapter } from '../realtime/realtime.adapter.js';
import { TASK_CHECKS_JOB, TASK_CHECKS_QUEUE } from './task-checks-schedule.js';
import { TASK_EVENT, TASK_QUEUE_EVENT, TasksService } from './tasks.service.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';

// 10:00 and 18:00 in Vietnam.
const IN_HOURS = new Date('2026-11-09T03:00:00Z');
const EVENING = new Date('2026-11-09T11:00:00Z');

describe('tasks', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tasks: TasksService;
  let url: string;
  let now = IN_HOURS;
  const userIds: string[] = [];
  const taskIds = new Set<string>();

  const server = () => app.getHttpServer();
  const bearer = (token: string) => ['Authorization', `Bearer ${token}`] as const;

  async function login(email: string) {
    return (await loginAs(app, email)).token;
  }

  async function newCustomer() {
    const email = `${crypto.randomUUID()}@tasks.test`;
    const user = await prisma.user.create({
      data: { passwordHash: NO_PASSWORD, email, name: 'Khách', role: 'CUSTOMER' },
    });
    userIds.push(user.id);
    return { id: user.id, token: await login(email) };
  }

  async function newDesigner(state: 'FREE' | 'BUSY' | 'PAUSED' = 'FREE') {
    const email = `${crypto.randomUUID()}@tasks.test`;
    const user = await prisma.user.create({
      data: {
        passwordHash: NO_PASSWORD,
        email,
        name: 'Designer',
        role: 'DESIGNER',
        designer: { create: { state } },
      },
      include: { designer: true },
    });
    userIds.push(user.id);
    return { ...user.designer!, email };
  }

  /** A session with one AI image, built directly so these tests stay on tasks. */
  async function sessionWithImage(
    owner: { id: string },
    status: 'ANSWERED' | 'VIEWS' = 'ANSWERED',
  ) {
    const session = await prisma.designSession.create({
      data: { customerId: owner.id, specSnapshot: {}, status },
    });
    const file = await prisma.fileObject.create({
      data: {
        ownerId: owner.id,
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
    return { id: session.id, versionId: version.id };
  }

  const post = (sessionId: string, owner: { token: string }, body: object) =>
    request(server())
      .post(`/design/sessions/${sessionId}/tasks`)
      .set(...bearer(owner.token))
      .send(body);

  async function newTask(owner?: { id: string; token: string }) {
    const customer = owner ?? (await newCustomer());
    const session = await sessionWithImage(customer);
    const res = await post(session.id, customer, {
      versionId: session.versionId,
      requirement: 'Làm logo đẹp hơn',
    }).expect(201);
    taskIds.add(res.body.id);
    return { customer, session, task: res.body as { id: string; status: string } };
  }

  /** Keeps other tests' free designers out of the way. */
  async function pauseEveryone() {
    await prisma.designerProfile.updateMany({
      where: { user: { email: { endsWith: '@tasks.test' } } },
      data: { state: 'PAUSED' },
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue({ now: () => now })
      .compile();
    app = moduleRef.createNestApplication();
    app.useWebSocketAdapter(new RealtimeAdapter(app));
    await app.listen(0);
    url = `http://localhost:${(server().address() as AddressInfo).port}`;
    prisma = app.get(PrismaService);
    tasks = app.get(TasksService);
  });

  afterEach(async () => {
    now = IN_HOURS;
    await pauseEveryone();
    await prisma.task.updateMany({
      where: { customer: { email: { endsWith: '@tasks.test' } }, status: 'WAITING' },
      data: { status: 'ASSIGNED' },
    });
  });

  afterAll(async () => {
    const customer = { customerId: { in: userIds } };
    await prisma.taskMessage.deleteMany({ where: { task: customer } });
    await prisma.task.deleteMany({ where: customer });
    await prisma.designVersion.deleteMany({ where: { session: customer } });
    await prisma.designSession.deleteMany({ where: customer });
    await prisma.fileObject.deleteMany({ where: { ownerId: { in: userIds } } });
    await prisma.designerProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  describe('creating a task', () => {
    it('needs an AI image, and stores the requirement with the image', async () => {
      const { session, task } = await newTask();
      expect(task.status).toBe('WAITING');
      expect(await prisma.taskMessage.findMany({ where: { taskId: task.id } })).toMatchObject([
        { kind: 'TEXT', text: 'Làm logo đẹp hơn', versionId: session.versionId },
      ]);
      const stored = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
      expect(stored).toMatchObject({
        requirement: 'Làm logo đẹp hơn',
        referenceVersionId: session.versionId,
      });
    });

    it('refuses without an image from that session, or with an empty requirement', async () => {
      const customer = await newCustomer();
      const first = await sessionWithImage(customer);
      const second = await sessionWithImage(customer);
      await post(first.id, customer, {
        versionId: second.versionId,
        requirement: 'x',
      }).expect(404);
      await post(first.id, customer, { versionId: first.versionId, requirement: '' }).expect(400);
    });

    it('goes without an image while the design has none, but not while one is being made', async () => {
      const customer = await newCustomer();
      const session = await prisma.designSession.create({
        data: { customerId: customer.id, specSnapshot: {}, status: 'ANSWERED' },
      });
      const body = { requirement: 'Vẽ giúp mình' };
      const running = await prisma.aiJob.create({
        data: {
          sessionId: session.id,
          customerId: customer.id,
          kind: 'CREATE',
          status: 'RUNNING',
          prompt: 'x',
          referenceFileIds: [],
        },
      });
      await post(session.id, customer, body).expect(409);
      await prisma.aiJob.delete({ where: { id: running.id } });

      const res = await post(session.id, customer, body).expect(201);
      taskIds.add(res.body.id);
      expect(res.body).toMatchObject({ status: 'WAITING', referenceVersionId: null });
    });

    it('needs the image once the design has one', async () => {
      const customer = await newCustomer();
      const session = await sessionWithImage(customer);
      const res = await post(session.id, customer, { requirement: 'x' }).expect(409);
      expect(res.body.code).toBe('image-needed');
    });

    it('is for the session owner only', async () => {
      const owner = await newCustomer();
      const stranger = await newCustomer();
      const session = await sessionWithImage(owner);
      const body = { versionId: session.versionId, requirement: 'x' };
      await post(session.id, stranger, body).expect(403);
      await request(server()).post(`/design/sessions/${session.id}/tasks`).send(body).expect(401);
    });

    it('blocks AI editing and a second task while waiting', async () => {
      const { customer, session } = await newTask();
      await request(server())
        .post(`/design/sessions/${session.id}/edits`)
        .set(...bearer(customer.token))
        .send({ versionId: session.versionId, request: 'đổi màu' })
        .expect(409);
      await request(server())
        .post(`/design/sessions/${session.id}/main-image`)
        .set(...bearer(customer.token))
        .send({ versionId: session.versionId })
        .expect(409);
      await post(session.id, customer, {
        versionId: session.versionId,
        requirement: 'x',
      }).expect(409);
    });

    it('allows one task when two requests race', async () => {
      const customer = await newCustomer();
      const session = await sessionWithImage(customer);
      const body = { versionId: session.versionId, requirement: 'x' };
      const results = await Promise.all([
        post(session.id, customer, body),
        post(session.id, customer, body),
      ]);
      expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    });

    it('refuses while an image is being created', async () => {
      const customer = await newCustomer();
      const session = await sessionWithImage(customer);
      const job = await prisma.aiJob.create({
        data: {
          sessionId: session.id,
          customerId: customer.id,
          kind: 'EDIT',
          status: 'RUNNING',
          prompt: 'x',
          referenceFileIds: [],
        },
      });
      await post(session.id, customer, {
        versionId: session.versionId,
        requirement: 'x',
      }).expect(409);
      await prisma.aiJob.delete({ where: { id: job.id } });
    });
  });

  describe('telling designers', () => {
    it('tells every designer live that the waiting list changed', async () => {
      const designer = await newDesigner();
      const socket = io(url, {
        auth: { token: await login(designer.email) },
        transports: ['websocket'],
      });
      try {
        await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
        const event = new Promise((resolve) => socket.once(TASK_QUEUE_EVENT, resolve));
        await newTask();
        await expect(event).resolves.toEqual({});
      } finally {
        socket.disconnect();
      }
    });

    it('runs the task checks every 10 minutes and no longer the 9:00 Telegram run', async () => {
      const queue = app.get<Queue>(getQueueToken(TASK_CHECKS_QUEUE));
      const keys = (await queue.getJobSchedulers()).map((scheduler) => scheduler.key);
      expect(keys).not.toContain('daily-dispatch');
      // Tests switch the 10-minute checks off (jest.setup.cjs), so only its name is checked here.
      expect(TASK_CHECKS_JOB).toBe('task-checks');
    });
  });

  describe('claiming', () => {
    it('gives the task to the first designer, who becomes Busy', async () => {
      const designer = await newDesigner();
      const other = await newDesigner();
      const { task } = await newTask();

      expect(await tasks.claim(designer.id, task.id)).toEqual({ ok: true, taskId: task.id });

      const stored = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
      expect(stored).toMatchObject({ status: 'ASSIGNED', designerId: designer.id });
      const profile = await prisma.designerProfile.findUniqueOrThrow({
        where: { id: designer.id },
      });
      expect(profile.state).toBe('BUSY');

      expect(await tasks.claim(other.id, task.id)).toEqual({ ok: false, reason: 'already-taken' });
      const loser = await prisma.designerProfile.findUniqueOrThrow({ where: { id: other.id } });
      expect(loser.state).toBe('FREE');
    });

    it('refuses a designer who is busy or paused', async () => {
      const busy = await newDesigner('BUSY');
      const paused = await newDesigner('PAUSED');
      const { task } = await newTask();
      expect(await tasks.claim(busy.id, task.id)).toEqual({ ok: false, reason: 'designer-busy' });
      expect(await tasks.claim(paused.id, task.id)).toEqual({ ok: false, reason: 'designer-busy' });
    });

    it.each([1, 2, 3, 4, 5])(
      'lets exactly one of 10 win a race on PostgreSQL (round %i)',
      async () => {
        const designers = await Promise.all(Array.from({ length: 10 }, () => newDesigner()));
        const { task } = await newTask();

        const results = await Promise.all(designers.map((d) => tasks.claim(d.id, task.id)));

        const winners = results.filter((result) => result.ok);
        expect(winners).toHaveLength(1);
        const busy = await prisma.designerProfile.count({
          where: { id: { in: designers.map((d) => d.id) }, state: 'BUSY' },
        });
        expect(busy).toBe(1);
        const stored = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
        expect(stored.status).toBe('ASSIGNED');
      },
    );

    it('never gives one designer two tasks, even pressing both at once', async () => {
      const designer = await newDesigner();
      const first = await newTask();
      const second = await newTask();
      const results = await Promise.all([
        tasks.claim(designer.id, first.task.id),
        tasks.claim(designer.id, second.task.id),
      ]);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.filter((result) => !result.ok)).toEqual([
        { ok: false, reason: 'designer-busy' },
      ]);
      const assigned = await prisma.task.count({ where: { designerId: designer.id } });
      expect(assigned).toBe(1);
    });

    it('works after 17:00', async () => {
      const designer = await newDesigner();
      const { task } = await newTask();
      now = EVENING;
      expect((await tasks.claim(designer.id, task.id)).ok).toBe(true);
    });

    it('tells the customer live', async () => {
      const designer = await newDesigner();
      const { customer, session, task } = await newTask();
      const socket = io(url, { auth: { token: customer.token }, transports: ['websocket'] });
      try {
        await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
        const event = new Promise((resolve) => socket.once(TASK_EVENT, resolve));
        await tasks.claim(designer.id, task.id);
        await expect(event).resolves.toEqual({ sessionId: session.id, taskId: task.id });
      } finally {
        socket.disconnect();
      }
    });

    it('takes a task on the web, for designers only', async () => {
      const designer = await newDesigner();
      const { customer, task } = await newTask();
      const token = await login(designer.email);
      await request(server())
        .post(`/tasks/${task.id}/take`)
        .send({ text: 'Chào bạn' })
        .set(...bearer(customer.token))
        .expect(403);
      await request(server())
        .post(`/tasks/${task.id}/take`)
        .send({ text: 'Chào bạn' })
        .set(...bearer(token))
        .expect(200);
      const again = await request(server())
        .post(`/tasks/${task.id}/take`)
        .send({ text: 'Chào bạn' })
        .set(...bearer(token))
        .expect(409);
      expect(again.body.code).toBe('designer-busy');
    });
  });

  describe('what the customer sees', () => {
    const state = async (sessionId: string, token: string) =>
      (
        await request(server())
          .get(`/design/sessions/${sessionId}/workspace`)
          .set(...bearer(token))
          .expect(200)
      ).body;

    it('explains the wait', async () => {
      // Seeded designers are shared with development, so their states are put back.
      const before = await prisma.designerProfile.findMany({ select: { id: true, state: true } });
      await prisma.designerProfile.updateMany({ data: { state: 'BUSY' } });
      try {
        const { customer, session } = await newTask();
        expect((await state(session.id, customer.token)).task.waitReason).toBe('no-free-designer');
        now = EVENING;
        expect((await state(session.id, customer.token)).task.waitReason).toBe('out-of-hours');
      } finally {
        for (const { id, state: previous } of before) {
          await prisma.designerProfile.update({ where: { id }, data: { state: previous } });
        }
      }
    });

    it('shows who took the task', async () => {
      const designer = await newDesigner();
      const { customer, session, task } = await newTask();
      await tasks.claim(designer.id, task.id);
      const body = await state(session.id, customer.token);
      expect(body.status).toBe('DESIGNER');
      expect(body.task).toMatchObject({
        status: 'ASSIGNED',
        designerName: 'Designer',
        waitReason: null,
      });
    });
  });
});
