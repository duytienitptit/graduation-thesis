import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';

/** A Vietnam time; these tests live in January 2020, where no other test writes. */
const vn = (local: string) => new Date(`${local}+07:00`);

describe('figures for admins', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: { id: string; token: string };
  let customer: { id: string; token: string };
  let designer: { id: string; designerId: string };
  const userIds: string[] = [];

  const server = () => app.getHttpServer();
  const get = (path: string, token = admin.token) =>
    request(server()).get(path).set('Authorization', `Bearer ${token}`);

  async function user(role: Role) {
    const email = `${crypto.randomUUID()}@stats.test`;
    const created = await prisma.user.create({
      data: {
        passwordHash: NO_PASSWORD,
        email,
        name: `Người thống kê ${role}`,
        role,
        ...(role === Role.DESIGNER ? { designer: { create: {} } } : {}),
      },
      include: { designer: true },
    });
    userIds.push(created.id);
    return {
      id: created.id,
      designerId: created.designer?.id ?? '',
      token: (await loginAs(app, email)).token,
    };
  }

  async function session() {
    const created = await prisma.designSession.create({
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
      data: { sessionId: created.id, fileId: file.id, source: 'AI' },
    });
    return { sessionId: created.id, versionId: version.id };
  }

  async function task(data: Record<string, unknown>) {
    const { sessionId, versionId } = await session();
    return prisma.task.create({
      data: {
        sessionId,
        customerId: customer.id,
        requirement: 'Thử thống kê',
        referenceVersionId: versionId,
        ...data,
      },
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    admin = await user(Role.ADMIN);
    customer = await user(Role.CUSTOMER);
    designer = await user(Role.DESIGNER);

    // Taken 30 minutes after queuing, done 4 hours later.
    await task({
      status: 'DONE',
      designerId: designer.designerId,
      createdAt: vn('2020-01-10T09:30:00'),
      queuedAt: vn('2020-01-10T09:30:00'),
      assignedAt: vn('2020-01-10T10:00:00'),
      doneAt: vn('2020-01-10T14:00:00'),
    });
    // Taken 90 minutes after queuing, then closed.
    await task({
      status: 'CLOSED',
      designerId: designer.designerId,
      createdAt: vn('2020-01-10T23:30:00'),
      queuedAt: vn('2020-01-10T23:30:00'),
      assignedAt: vn('2020-01-11T01:00:00'),
      closedAt: vn('2020-01-11T08:00:00'),
      closeReason: 'Khách im lặng',
    });
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: 'TASK_REQUEUED',
        entityId: crypto.randomUUID(),
        data: { reason: 'Im lặng', designerId: designer.designerId },
        createdAt: vn('2020-01-12T10:00:00'),
      },
    });

    // Just after midnight in Vietnam is still the day before in UTC.
    const { sessionId } = await session();
    await prisma.aiJob.createMany({
      data: [
        { createdAt: vn('2020-01-11T00:30:00'), status: 'DONE' as const, costUsd: 0.067 },
        { createdAt: vn('2020-01-11T09:00:00'), status: 'FAILED' as const, costUsd: null },
      ].map((job) => ({
        ...job,
        sessionId,
        customerId: customer.id,
        kind: 'CREATE' as const,
        prompt: 'x',
      })),
    });
    const locked = await prisma.lockedProduct.create({ data: { sessionId } });
    const order = await prisma.order.create({
      data: {
        lockedProductId: locked.id,
        customerId: customer.id,
        phone: '0912345678',
        snapshot: {},
        originalSnapshot: {},
        createdAt: vn('2020-01-12T09:00:00'),
      },
    });
    await prisma.orderEvent.create({
      data: {
        orderId: order.id,
        actorId: admin.id,
        action: 'CONFIRM',
        note: 'Chốt',
        createdAt: vn('2020-01-12T15:00:00'),
      },
    });
  });

  afterAll(async () => {
    const mine = { customerId: { in: userIds } };
    await prisma.order.deleteMany({ where: mine });
    await prisma.lockedProduct.deleteMany({ where: { session: mine } });
    await prisma.aiJob.deleteMany({ where: mine });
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

  it('counts each designer’s work and averages in the range', async () => {
    const res = await get('/admin/stats/designers?from=2020-01-10&to=2020-01-12').expect(200);
    expect(res.body.from).toBe('2020-01-10');
    expect(
      res.body.designers.find((row: { userId: string }) => row.userId === designer.id),
    ).toEqual({
      userId: designer.id,
      name: 'Người thống kê DESIGNER',
      state: 'FREE',
      taken: 2,
      done: 1,
      closed: 1,
      returned: 1,
      avgTakeMinutes: 60,
      avgWorkHours: 4,
    });

    const before = await get('/admin/stats/designers?from=2020-01-01&to=2020-01-09').expect(200);
    expect(
      before.body.designers.find((row: { userId: string }) => row.userId === designer.id),
    ).toMatchObject({
      taken: 0,
      done: 0,
      avgTakeMinutes: null,
    });
  });

  it('counts by Vietnam day, with empty days included', async () => {
    const res = await get('/admin/stats/daily?from=2020-01-10&to=2020-01-13').expect(200);
    expect(res.body.days).toEqual([
      expect.objectContaining({ day: '2020-01-10', tasksCreated: 2, tasksDone: 1, aiImages: 0 }),
      expect.objectContaining({
        day: '2020-01-11',
        tasksCreated: 0,
        tasksClosed: 1,
        aiImages: 2,
        aiFailed: 1,
        aiCostUsd: 0.067,
      }),
      expect.objectContaining({ day: '2020-01-12', ordersCreated: 1, ordersConfirmed: 1 }),
      {
        day: '2020-01-13',
        tasksCreated: 0,
        tasksDone: 0,
        tasksClosed: 0,
        tasksCancelled: 0,
        aiImages: 0,
        aiFailed: 0,
        aiCostUsd: 0,
        ordersCreated: 0,
        ordersConfirmed: 0,
      },
    ]);
  });

  it('defaults to the last 30 days and refuses bad ranges', async () => {
    const res = await get('/admin/stats/daily').expect(200);
    expect(res.body.days).toHaveLength(30);
    expect(res.body.to).toBe(res.body.days.at(-1).day);

    expect(
      (await get('/admin/stats/daily?from=2020-01-13&to=2020-01-10').expect(400)).body.code,
    ).toBe('bad-range');
    expect(
      (await get('/admin/stats/daily?from=2019-01-01&to=2020-06-01').expect(400)).body.code,
    ).toBe('range-too-long');
    await get('/admin/stats/daily?from=10/01/2020').expect(400);
    await get('/admin/stats/designers', customer.token).expect(403);
  });
});
