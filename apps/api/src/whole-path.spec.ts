import { recordTestDeposit } from './testing/paid-deposit.js';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { Response } from 'supertest';
import { AppModule } from './app.module.js';
import { Role } from './generated/prisma/enums.js';
import { PrismaService } from './prisma/prisma.service.js';
import { ImageProvider } from './ai/image-provider.js';
import { StubImageProvider } from './testing/image-stub.js';
import { loginAs, NO_PASSWORD } from './testing/login.js';

/**
 * Plan step 10.9 for the backend: one order from sign-up to the workshop, through the merged
 * parts in one app (Person 1's login, catalog and orders, this part's design flow). Images come
 * from a test stand-in; each part has its own detailed tests.
 */
describe('the whole path', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `${crypto.randomUUID()}@flow.test`;
  const emails = [email];
  /** The seeded admin acts in these tests, so its audit rows are removed by entity. */
  const taskIds: string[] = [];
  const mine = { endsWith: '@flow.test' };

  const server = () => app.getHttpServer();
  const bearer = (token: string) => ['Authorization', `Bearer ${token}`] as const;

  function cookieToken(res: Response) {
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    return cookies
      .find((c) => c.startsWith('session='))!
      .split(';')[0]
      .slice('session='.length);
  }

  async function until(check: () => Promise<boolean>, what: string) {
    for (let i = 0; i < 500; i++) {
      if (await check()) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`${what} did not happen`);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ImageProvider)
      .useValue(new StubImageProvider())
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    const customer = { customer: { email: { in: emails } } };
    const session = { session: customer };
    await prisma.taskMessage.deleteMany({ where: { task: customer } });
    await prisma.task.deleteMany({ where: customer });
    await prisma.auditLog.deleteMany({
      where: { OR: [{ actor: { email: mine } }, { entityId: { in: taskIds } }] },
    });
    await prisma.order.deleteMany({ where: customer });
    await prisma.lockedProduct.deleteMany({ where: session });
    await prisma.aiJob.deleteMany({ where: customer });
    await prisma.productView.deleteMany({ where: session });
    await prisma.designVersion.deleteMany({ where: session });
    await prisma.designSession.deleteMany({ where: customer });
    await prisma.fileObject.deleteMany({ where: { owner: { email: { in: emails } } } });
    await prisma.designerProfile.deleteMany({ where: { user: { email: mine } } });
    await prisma.session.deleteMany({ where: { user: { email: mine } } });
    await prisma.user.deleteMany({ where: { email: mine } });
    await app.close();
  });

  it('goes from signing up to the workshop receiving the order', async () => {
    // A visitor sees the shirts and a price without logging in.
    const products = (await request(server()).get('/catalog/products').expect(200)).body;
    expect(products.map((p: { id: string }) => p.id)).toContain('printed-shirt');
    const specs = {
      productId: 'printed-shirt',
      colourId: 'navy',
      materialId: 'cotton',
      size: 'L',
      quantity: 20,
    };
    const quote = (await request(server()).post('/catalog/quote').send(specs).expect(200)).body;
    expect(quote).toMatchObject({ discountPercent: 5, unitPrice: 90_250, total: 1_805_000 });

    // The visitor signs up and keeps the session cookie.
    const signedUp = await request(server())
      .post('/auth/register')
      .send({ name: 'Khách Trọn Luồng', email, password: 'mat-khau-tron-luong' })
      .expect(201);
    const customer = bearer(cookieToken(signedUp));

    // Specs, answers, the first AI image.
    const session = (
      await request(server())
        .post('/design/sessions')
        .set(...customer)
        .send(specs)
        .expect(201)
    ).body;
    expect(session.specSnapshot.quote).toEqual(quote);
    const base = `/design/sessions/${session.id}`;
    await request(server())
      .put(`${base}/answers`)
      .set(...customer)
      .send({
        answers: {
          main_image: 'Con mèo đội mũ',
          image_style: 'cartoon',
          print_placement: 'large-centre-chest',
          back_print: 'plain',
          template: 'none',
          theme: 'animals',
          occasion: 'personal',
          style: 'minimal',
          has_text: 'no',
        },
      })
      .expect(200);
    await request(server())
      .post(`${base}/answers/submit`)
      .set(...customer)
      .expect(200);
    const job = (
      await request(server())
        .post(`${base}/images`)
        .set(...customer)
        .expect(201)
    ).body;
    let versionId = '';
    await until(async () => {
      const found = await prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } });
      versionId = found.versionId ?? '';
      return found.status === 'DONE';
    }, 'The first image');

    // The main image, the generated views, approval and the lock.
    const chosen = await request(server())
      .post(`${base}/main-image`)
      .set(...customer)
      .send({ versionId })
      .expect(201);
    const back = chosen.body.find((v: { type: string }) => v.type === 'BACK');
    await request(server())
      .post(`${base}/views/${back.id}/generate`)
      .set(...customer)
      .send({ back: { back_print: 'printed', back_description: 'Chữ MÈO nhỏ giữa lưng' } })
      .expect(201);
    await until(
      async () =>
        !(await prisma.aiJob.count({
          where: { sessionId: session.id, status: { in: ['QUEUED', 'RUNNING'] } },
        })),
      'The views',
    );
    const { views } = (
      await request(server())
        .get(`${base}/workspace`)
        .set(...customer)
        .expect(200)
    ).body;
    for (const view of views.filter((v: { type: string }) => v.type !== 'FRONT')) {
      await request(server())
        .post(`${base}/views/${view.id}/approve`)
        .set(...customer)
        .expect(200);
    }
    const locked = (
      await request(server())
        .post(`${base}/lock`)
        .set(...customer)
        .expect(201)
    ).body;

    // Verified test-only deposit; gateway signature handling has its own integration suite.
    await recordTestDeposit(app, locked.id);

    // The order uses the paid quote.
    const order = (
      await request(server())
        .post('/orders')
        .set(...customer)
        .send({ lockedProductId: locked.id, phone: '0912 345 678', contactName: 'Khách' })
        .expect(201)
    ).body;
    expect(order).toMatchObject({
      status: 'WAITING_CONTACT',
      snapshot: { quote: { total: 1_805_000 }, priceSource: 'CATALOG' },
    });

    // The admin sees it, calls, confirms and hands it off.
    const admin = bearer((await loginAs(app, 'quanly.anh@faxtech.vn')).token);
    const listed = (
      await request(server())
        .get('/orders')
        .set(...admin)
        .expect(200)
    ).body;
    expect(listed.map((o: { id: string }) => o.id)).toContain(order.id);
    const act = (who: readonly [string, string], body: object) =>
      request(server())
        .post(`/orders/${order.id}/actions`)
        .set(...who)
        .send(body)
        .expect(200);
    await act(admin, { action: 'CONFIRM', note: 'Khách xác nhận qua điện thoại', revision: 1 });
    await act(admin, { action: 'HANDOFF', note: 'In trong tuần', revision: 2 });
    const stats = (
      await request(server())
        .get('/admin/stats')
        .set(...admin)
        .expect(200)
    ).body;
    expect(stats.revenue).toBeGreaterThanOrEqual(1_805_000);

    // The workshop sees what to print, with the three views and no price, and receives it.
    const workshop = bearer((await loginAs(app, 'xuong.cong@faxtech.vn')).token);
    const toPrint = (
      await request(server())
        .get(`/orders/${order.id}`)
        .set(...workshop)
        .expect(200)
    ).body;
    expect(toPrint.snapshot).not.toHaveProperty('quote');
    expect(toPrint.design.views.map((v: { type: string }) => v.type).sort()).toEqual([
      'BACK',
      'CLOSE_UP',
      'FRONT',
    ]);
    await act(workshop, { action: 'RECEIVE', note: 'Xưởng đã nhận', revision: 3 });

    await act(workshop, { action: 'START_PRODUCTION', note: 'Đang sản xuất', revision: 4 });
    await act(workshop, {
      action: 'COMPLETE_PRODUCTION',
      note: 'Đã sản xuất đủ số lượng',
      revision: 5,
    });
    await act(workshop, { action: 'SHIP', note: 'Đã giao đơn vị vận chuyển', revision: 6 });

    // The customer follows the complete production and shipment lifecycle.
    const mine = (
      await request(server())
        .get(`/orders/${order.id}`)
        .set(...customer)
        .expect(200)
    ).body;
    expect(mine.status).toBe('SHIPPED');
    expect(mine.events.map((e: { action: string }) => e.action)).toEqual([
      'CREATED',
      'CONFIRM',
      'HANDOFF',
      'RECEIVE',
      'START_PRODUCTION',
      'COMPLETE_PRODUCTION',
      'SHIP',
    ]);
  });

  it("lets an admin return a silent designer's task and then cancel it", async () => {
    const customerEmail = `${crypto.randomUUID()}@flow.test`;
    emails.push(customerEmail);
    const signedUp = await request(server())
      .post('/auth/register')
      .send({ name: 'Khách Cần Designer', email: customerEmail, password: 'mat-khau-tron-luong' })
      .expect(201);
    const customer = bearer(cookieToken(signedUp));

    async function designer() {
      const designerEmail = `${crypto.randomUUID()}@flow.test`;
      await prisma.user.create({
        data: {
          email: designerEmail,
          name: 'Designer Trọn Luồng',
          role: Role.DESIGNER,
          passwordHash: NO_PASSWORD,
          designer: { create: {} },
        },
      });
      const { token, user } = await loginAs(app, designerEmail);
      return { id: user.id, auth: bearer(token) };
    }

    // A session with an AI image, then a task for a designer.
    const specs = {
      productId: 'football-shirt',
      colourId: 'red',
      materialId: 'mesh',
      size: 'M',
      quantity: 12,
    };
    const session = (
      await request(server())
        .post('/design/sessions')
        .set(...customer)
        .send(specs)
        .expect(201)
    ).body;
    const base = `/design/sessions/${session.id}`;
    await request(server())
      .put(`${base}/answers`)
      .set(...customer)
      .send({
        answers: {
          team_name: 'FC Trọn Luồng',
          pattern: 'plain',
          collar: 'round',
          has_logo: 'no',
          template: 'none',
          occasion: 'team',
          style: 'bold',
          has_text: 'no',
        },
      })
      .expect(200);
    await request(server())
      .post(`${base}/answers/submit`)
      .set(...customer)
      .expect(200);
    const job = (
      await request(server())
        .post(`${base}/images`)
        .set(...customer)
        .expect(201)
    ).body;
    let versionId = '';
    await until(async () => {
      const found = await prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } });
      versionId = found.versionId ?? '';
      return found.status === 'DONE';
    }, 'The image');
    const task = (
      await request(server())
        .post(`${base}/tasks`)
        .set(...customer)
        .send({ versionId, requirement: 'Thêm sọc đỏ trắng' })
        .expect(201)
    ).body;
    taskIds.push(task.id);

    // A designer takes it and goes silent; the admin returns it to the queue.
    const silent = await designer();
    await request(server())
      .post(`/tasks/${task.id}/take`)
      .send({ text: 'Chào bạn' })
      .set(...silent.auth)
      .expect(200);
    const admin = bearer((await loginAs(app, 'quanly.anh@faxtech.vn')).token);
    const taken = (
      await request(server())
        .get('/admin/tasks?status=ASSIGNED')
        .set(...admin)
        .expect(200)
    ).body;
    expect(taken.map((t: { id: string }) => t.id)).toContain(task.id);
    await request(server())
      .post(`/admin/tasks/${task.id}/requeue`)
      .set(...admin)
      .send({ reason: 'Designer im lặng 24 giờ' })
      .expect(200);
    await request(server())
      .get(`/tasks/${task.id}`)
      .set(...silent.auth)
      .expect(403);
    const designers = (
      await request(server())
        .get('/admin/designers')
        .set(...admin)
        .expect(200)
    ).body;
    expect(designers.find((d: { userId: string }) => d.userId === silent.id)).toMatchObject({
      state: 'FREE',
    });

    // A second designer takes it, and the chat still shows why it came back.
    const next = await designer();
    await request(server())
      .post(`/tasks/${task.id}/take`)
      .send({ text: 'Chào bạn' })
      .set(...next.auth)
      .expect(200);
    const chat = (
      await request(server())
        .get(`/tasks/${task.id}/messages`)
        .set(...next.auth)
        .expect(200)
    ).body;
    expect(chat.at(-2).text).toContain('Designer im lặng 24 giờ');

    // The customer changes their mind by phone, so the admin cancels it.
    await request(server())
      .post(`/admin/tasks/${task.id}/cancel`)
      .set(...admin)
      .send({ reason: 'Khách muốn tự làm bằng AI' })
      .expect(200);
    const seen = (
      await request(server())
        .get(`/tasks/${task.id}`)
        .set(...customer)
        .expect(200)
    ).body;
    expect(seen).toMatchObject({ status: 'CANCELLED', cancelReason: 'Khách muốn tự làm bằng AI' });
    const workspace = (
      await request(server())
        .get(`${base}/workspace`)
        .set(...customer)
        .expect(200)
    ).body;
    expect(workspace.status).toBe('ANSWERED');

    // The figures count the return against the silent designer.
    const figures = (
      await request(server())
        .get('/admin/stats/designers')
        .set(...admin)
        .expect(200)
    ).body;
    expect(figures.designers.find((d: { userId: string }) => d.userId === silent.id)).toMatchObject(
      {
        taken: 0,
        returned: 1,
      },
    );
  });
});
