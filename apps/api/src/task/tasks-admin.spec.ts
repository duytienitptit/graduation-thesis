import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';
import { TaskDispatchService } from './task-dispatch.service.js';
import { TaskNoticeSender } from './task-notice-sender.js';

type Person = { id: string; token: string; designerId?: string };

const DAY_MS = 24 * 60 * 60 * 1000;

describe('tasks for admins', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Person;
  let customer: Person;
  const dispatch = jest.fn(async () => undefined);
  const markTaken = jest.fn(async (..._args: unknown[]) => undefined);
  const userIds: string[] = [];

  const server = () => app.getHttpServer();
  const as = (who: Person) => ['Authorization', `Bearer ${who.token}`] as const;
  const post = (who: Person, path: string, body: object = {}) =>
    request(server()).post(path).set(...as(who)).send(body);
  const list = async (query = '') =>
    (await request(server()).get(`/admin/tasks${query}`).set(...as(admin)).expect(200)).body as {
      id: string;
      slow: boolean;
      status: string;
    }[];

  async function person(role: Role, state?: 'FREE' | 'BUSY' | 'PAUSED'): Promise<Person> {
    const email = `${crypto.randomUUID()}@tasks-admin.test`;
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

  /** A task made directly, with a chat and a Telegram notice; the task flow has its own tests. */
  async function task(options: {
    designer?: Person;
    alerts?: { noTaker?: boolean; silence?: boolean };
    queuedDaysAgo?: number;
  }) {
    const { designer, alerts = {}, queuedDaysAgo = 0 } = options;
    const session = await prisma.designSession.create({
      data: {
        customerId: customer.id,
        status: 'DESIGNER',
        specSnapshot: {
          product: { id: 'printed-shirt', name: 'Áo in hình', shirtType: 'PRINTED' },
          colour: { id: 'white', name: 'Trắng', hex: '#ffffff' },
          material: { id: 'cotton', name: 'Cotton 100%' },
          size: 'M',
          quantity: 2,
        },
        answers: { main_image: 'Con mèo', back_print: 'plain' },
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
    const queued = new Date(Date.now() - queuedDaysAgo * DAY_MS);
    const created = await prisma.task.create({
      data: {
        sessionId: session.id,
        customerId: customer.id,
        requirement: 'Làm con mèo to hơn',
        referenceVersionId: version.id,
        createdAt: queued,
        queuedAt: queued,
        status: designer ? 'ASSIGNED' : 'WAITING',
        designerId: designer?.designerId,
        assignedAt: designer ? new Date() : null,
        agreedVersionId: designer ? version.id : null,
        agreedAt: designer ? new Date() : null,
        finalVersionId: designer ? version.id : null,
        backDescription: designer ? 'Chữ MÈO ở lưng' : null,
        noTakerNoticeAt: alerts.noTaker ? new Date() : null,
        silenceAlertAt: alerts.silence ? new Date() : null,
      },
    });
    if (designer) {
      await prisma.taskMessage.create({
        data: { taskId: created.id, senderId: designer.id, kind: 'TEXT', text: 'Mình nhận nhé' },
      });
      await prisma.taskNotice.create({
        data: { taskId: created.id, designerId: designer.designerId!, dayKey: 'test-day' },
      });
    }
    return created;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TaskDispatchService)
      .useValue({ dispatch })
      .overrideProvider(TaskNoticeSender)
      .useValue({ canReach: () => false, send: async () => null, markTaken, messageWaiting: async () => {} })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    admin = await person(Role.ADMIN);
    customer = await person(Role.CUSTOMER);
  });

  beforeEach(() => {
    dispatch.mockClear();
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
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.designerProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('is for admins only', async () => {
    await request(server()).get('/admin/tasks').set(...as(customer)).expect(403);
    const designer = await person(Role.DESIGNER, 'BUSY');
    const held = await task({ designer });
    await post(designer, `/admin/tasks/${held.id}/requeue`, { reason: 'Thử quyền' }).expect(403);
  });

  describe('the list', () => {
    it('filters by status and by the slow signals', async () => {
      const silentDesigner = await person(Role.DESIGNER, 'BUSY');
      const silent = await task({ designer: silentDesigner, alerts: { silence: true } });
      const untaken = await task({ alerts: { noTaker: true } });
      const fine = await task({});

      const slow = await list('?slow=true');
      expect(slow.map((t) => t.id)).toEqual(expect.arrayContaining([silent.id, untaken.id]));
      expect(slow.map((t) => t.id)).not.toContain(fine.id);
      expect(slow.every((t) => t.slow)).toBe(true);

      const waiting = await list('?status=WAITING');
      expect(waiting.every((t) => t.status === 'WAITING')).toBe(true);
      const row = (await list()).find((t) => t.id === silent.id);
      expect(row).toMatchObject({
        productName: 'Áo in hình',
        customer: { id: customer.id },
        designer: { userId: silentDesigner.id },
        slow: true,
      });
      await request(server()).get('/admin/tasks?status=LOST').set(...as(admin)).expect(400);
    });
  });

  describe('returning a taken task to the queue', () => {
    it('keeps the task and its chat, frees the designer and starts over', async () => {
      const designer = await person(Role.DESIGNER, 'BUSY');
      const held = await task({ designer, alerts: { silence: true }, queuedDaysAgo: 3 });

      const res = await post(admin, `/admin/tasks/${held.id}/requeue`, {
        reason: 'Designer im lặng 24 giờ',
      }).expect(200);
      expect(res.body).toMatchObject({ id: held.id, status: 'WAITING', designer: null, slow: false });

      const after = await prisma.task.findUniqueOrThrow({ where: { id: held.id } });
      expect(after).toMatchObject({
        designerId: null,
        agreedVersionId: null,
        finalVersionId: null,
        backDescription: null,
        silenceAlertAt: null,
        noTakerNoticeAt: null,
      });
      expect(Date.now() - after.queuedAt.getTime()).toBeLessThan(60_000);
      expect(await prisma.designerProfile.findUnique({ where: { id: designer.designerId } })).toMatchObject({
        state: 'FREE',
      });
      expect(await prisma.taskNotice.count({ where: { taskId: held.id } })).toBe(0);

      const chat = await prisma.taskMessage.findMany({ where: { taskId: held.id }, orderBy: { createdAt: 'asc' } });
      expect(chat.map((m) => m.text)).toEqual([
        'Mình nhận nhé',
        'Quản trị đã trả yêu cầu về hàng chờ để tìm designer khác. Lý do: Designer im lặng 24 giờ',
      ]);
      expect(dispatch).toHaveBeenCalledTimes(1);
      expect(await prisma.auditLog.count({ where: { entityId: held.id, action: 'TASK_REQUEUED' } })).toBe(1);

      // The old designer no longer sees it; the customer's 48 hours start again.
      await request(server()).get(`/tasks/${held.id}`).set(...as(designer)).expect(403);
      const early = await post(customer, `/tasks/${held.id}/cancel`).expect(409);
      expect(early.body.code).toBe('too-early');
    });

    it('leaves a paused designer paused, and refuses a task that is not taken', async () => {
      const designer = await person(Role.DESIGNER, 'PAUSED');
      const held = await task({ designer });
      await post(admin, `/admin/tasks/${held.id}/requeue`, { reason: 'Designer nghỉ phép' }).expect(200);
      expect((await prisma.designerProfile.findUnique({ where: { id: designer.designerId } }))!.state).toBe(
        'PAUSED',
      );

      const again = await post(admin, `/admin/tasks/${held.id}/requeue`, { reason: 'Lần nữa' }).expect(409);
      expect(again.body.code).toBe('not-assigned');
      await post(admin, `/admin/tasks/${held.id}/requeue`, { reason: '' }).expect(400);
      await post(admin, `/admin/tasks/${crypto.randomUUID()}/requeue`, { reason: 'Không có' }).expect(404);
    });
  });

  describe('cancelling', () => {
    it('cancels a taken task with a reason the customer sees, and frees the designer', async () => {
      const designer = await person(Role.DESIGNER, 'BUSY');
      const held = await task({ designer });

      const res = await post(admin, `/admin/tasks/${held.id}/cancel`, {
        reason: 'Khách đổi ý qua điện thoại',
      }).expect(200);
      expect(res.body).toMatchObject({ status: 'CANCELLED', cancelReason: 'Khách đổi ý qua điện thoại' });

      const seen = (await request(server()).get(`/tasks/${held.id}`).set(...as(customer)).expect(200)).body;
      expect(seen.cancelReason).toBe('Khách đổi ý qua điện thoại');
      expect((await prisma.designSession.findUnique({ where: { id: held.sessionId } }))!.status).toBe('ANSWERED');
      expect((await prisma.designerProfile.findUnique({ where: { id: designer.designerId } }))!.state).toBe('FREE');
      expect(markTaken).toHaveBeenCalledWith(
        expect.objectContaining({ id: held.id }),
        [expect.objectContaining({ id: expect.any(String) })],
        'cancelled',
      );
      expect(dispatch).toHaveBeenCalledTimes(1);
      expect(await prisma.auditLog.count({ where: { entityId: held.id, action: 'TASK_CANCELLED' } })).toBe(1);
    });

    it('cancels a waiting task too, but not one that has ended', async () => {
      const waiting = await task({});
      await post(admin, `/admin/tasks/${waiting.id}/cancel`, { reason: 'Trùng yêu cầu' }).expect(200);
      expect(dispatch).not.toHaveBeenCalled();
      const ended = await post(admin, `/admin/tasks/${waiting.id}/cancel`, { reason: 'Lần nữa' }).expect(409);
      expect(ended.body.code).toBe('not-open');
    });
  });
});
