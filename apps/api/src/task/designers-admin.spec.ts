import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';
import { TaskDispatchService } from './task-dispatch.service.js';

type State = 'FREE' | 'BUSY' | 'PAUSED';

describe('designers for admins', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: string;
  let customer: { id: string; token: string };
  const dispatch = jest.fn(async () => undefined);
  const userIds: string[] = [];

  const server = () => app.getHttpServer();
  const as = (token: string) => ['Authorization', `Bearer ${token}`] as const;
  const setState = (userId: string, state: string) =>
    request(server()).patch(`/admin/designers/${userId}/state`).set(...as(admin)).send({ state });

  async function user(role: Role, designer?: { state: State; chat?: string }, active = true) {
    const email = `${crypto.randomUUID()}@designers-admin.test`;
    const created = await prisma.user.create({
      data: {
        passwordHash: NO_PASSWORD,
        email,
        name: `Người ${role}`,
        role,
        active,
        ...(designer
          ? { designer: { create: { state: designer.state, telegramChatId: designer.chat } } }
          : {}),
      },
      include: { designer: true },
    });
    userIds.push(created.id);
    return { id: created.id, designerId: created.designer?.id, token: (await loginAs(app, email)).token };
  }

  /** A task held by the designer, made directly; the task flow has its own tests. */
  async function heldTask(designerId: string, status: 'ASSIGNED' | 'DONE' = 'ASSIGNED') {
    const session = await prisma.designSession.create({
      data: { customerId: customer.id, status: 'DESIGNER', specSnapshot: {} },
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
    return prisma.task.create({
      data: {
        sessionId: session.id,
        customerId: customer.id,
        requirement: 'Làm logo to hơn',
        referenceVersionId: version.id,
        status,
        designerId,
        assignedAt: new Date(),
      },
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TaskDispatchService)
      .useValue({ dispatch })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    admin = (await user(Role.ADMIN)).token;
    customer = await user(Role.CUSTOMER);
  });

  afterAll(async () => {
    const mine = { customerId: { in: userIds } };
    await prisma.task.deleteMany({ where: mine });
    await prisma.designVersion.deleteMany({ where: { session: mine } });
    await prisma.designSession.deleteMany({ where: mine });
    await prisma.fileObject.deleteMany({ where: { ownerId: { in: userIds } } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.designerProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('is for admins only', async () => {
    await request(server()).get('/admin/designers').set(...as(customer.token)).expect(403);
    await request(server()).get('/admin/designers').expect(401);
  });

  it('lists designers with their state, Telegram link, current task and finished work', async () => {
    const busy = await user(Role.DESIGNER, { state: 'BUSY', chat: crypto.randomUUID() });
    const task = await heldTask(busy.designerId!);
    await heldTask(busy.designerId!, 'DONE');
    await heldTask(busy.designerId!, 'DONE');

    const list = (await request(server()).get('/admin/designers').set(...as(admin)).expect(200)).body;
    expect(list.find((row: { userId: string }) => row.userId === busy.id)).toMatchObject({
      state: 'BUSY',
      active: true,
      telegramLinked: true,
      doneCount: 2,
      closedCount: 0,
      currentTasks: [{ id: task.id, requirement: 'Làm logo to hơn' }],
    });
    expect(list.every((row: object) => !('telegramChatId' in row))).toBe(true);
  });

  it('pauses a free designer and frees them again, sending waiting tasks at once', async () => {
    const designer = await user(Role.DESIGNER, { state: 'FREE' });
    dispatch.mockClear();

    const paused = await setState(designer.id, 'PAUSED').expect(200);
    expect(paused.body).toMatchObject({ userId: designer.id, state: 'PAUSED' });
    expect(dispatch).not.toHaveBeenCalled();

    await setState(designer.id, 'FREE').expect(200);
    expect(dispatch).toHaveBeenCalledTimes(1);
    const logs = await prisma.auditLog.findMany({
      where: { entityId: designer.id, action: 'DESIGNER_STATE' },
      orderBy: { createdAt: 'asc' },
    });
    expect(logs.map((log) => log.data)).toEqual([
      { from: 'FREE', to: 'PAUSED' },
      { from: 'PAUSED', to: 'FREE' },
    ]);
  });

  it('refuses while the designer holds a task, by state or by the task itself', async () => {
    const busy = await user(Role.DESIGNER, { state: 'BUSY' });
    const res = await setState(busy.id, 'PAUSED').expect(409);
    expect(res.body.code).toBe('designer-has-task');

    // Old data: Free, yet holding a task.
    const odd = await user(Role.DESIGNER, { state: 'FREE' });
    await heldTask(odd.designerId!);
    expect((await setState(odd.id, 'PAUSED').expect(409)).body.code).toBe('designer-has-task');
  });

  it('does not free a switched-off account', async () => {
    const off = await user(Role.DESIGNER, { state: 'PAUSED' }, false);
    expect((await setState(off.id, 'FREE').expect(409)).body.code).toBe('account-off');
  });

  it('accepts only Free or Paused, and only for designers', async () => {
    const designer = await user(Role.DESIGNER, { state: 'FREE' });
    await setState(designer.id, 'BUSY').expect(400);
    await setState(customer.id, 'PAUSED').expect(404);
    await setState(crypto.randomUUID(), 'PAUSED').expect(404);
  });
});
