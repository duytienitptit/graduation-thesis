import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { Response } from 'supertest';
import { AppModule } from './app.module.js';
import { PrismaService } from './prisma/prisma.service.js';
import { loginAs } from './testing/login.js';

/**
 * Plan step 10.9 for the backend: one order from sign-up to the workshop, through the merged
 * parts in one app (Person 1's login, catalog and orders, this part's design flow). Images come
 * from the fake provider; each part has its own detailed tests.
 */
describe('the whole path', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `${crypto.randomUUID()}@flow.test`;

  const server = () => app.getHttpServer();
  const bearer = (token: string) => ['Authorization', `Bearer ${token}`] as const;

  function cookieToken(res: Response) {
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    return cookies.find((c) => c.startsWith('session='))!.split(';')[0].slice('session='.length);
  }

  async function until(check: () => Promise<boolean>, what: string) {
    for (let i = 0; i < 500; i++) {
      if (await check()) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`${what} did not happen`);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    const customer = { customer: { email } };
    const session = { session: customer };
    await prisma.order.deleteMany({ where: customer });
    await prisma.lockedProduct.deleteMany({ where: session });
    await prisma.aiJob.deleteMany({ where: customer });
    await prisma.productView.deleteMany({ where: session });
    await prisma.designVersion.deleteMany({ where: session });
    await prisma.designSession.deleteMany({ where: customer });
    await prisma.fileObject.deleteMany({ where: { owner: { email } } });
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
  });

  it('goes from signing up to the workshop receiving the order', async () => {
    // A visitor sees the shirts and a price without logging in.
    const products = (await request(server()).get('/catalog/products').expect(200)).body;
    expect(products.map((p: { id: string }) => p.id)).toContain('printed-shirt');
    const specs = { productId: 'printed-shirt', colourId: 'navy', materialId: 'cotton', size: 'L', quantity: 20 };
    const quote = (await request(server()).post('/catalog/quote').send(specs).expect(200)).body;
    expect(quote).toMatchObject({ discountPercent: 5, unitPrice: 90_250, total: 1_805_000 });

    // The visitor signs up and keeps the session cookie.
    const signedUp = await request(server())
      .post('/auth/register')
      .send({ name: 'Khách Trọn Luồng', email, password: 'mat-khau-tron-luong' })
      .expect(201);
    const customer = bearer(cookieToken(signedUp));

    // Specs, answers, the first AI image.
    const session = (await request(server()).post('/design/sessions').set(...customer).send(specs).expect(201)).body;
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
          occasion: 'personal',
          style: 'minimal',
          has_text: 'no',
        },
      })
      .expect(200);
    await request(server()).post(`${base}/answers/submit`).set(...customer).expect(200);
    const job = (await request(server()).post(`${base}/images`).set(...customer).expect(201)).body;
    let versionId = '';
    await until(async () => {
      const found = await prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } });
      versionId = found.versionId ?? '';
      return found.status === 'DONE';
    }, 'The first image');

    // The main image, the generated views, approval and the lock.
    await request(server()).post(`${base}/main-image`).set(...customer).send({ versionId }).expect(201);
    await until(
      async () => !(await prisma.aiJob.count({ where: { sessionId: session.id, status: { in: ['QUEUED', 'RUNNING'] } } })),
      'The views',
    );
    const { views } = (await request(server()).get(`${base}/workspace`).set(...customer).expect(200)).body;
    for (const view of views.filter((v: { type: string }) => v.type !== 'FRONT')) {
      await request(server()).post(`${base}/views/${view.id}/approve`).set(...customer).expect(200);
    }
    const locked = (await request(server()).post(`${base}/lock`).set(...customer).expect(201)).body;

    // The order, at today's price.
    const order = (
      await request(server())
        .post('/orders')
        .set(...customer)
        .send({ lockedProductId: locked.id, phone: '0912 345 678', contactName: 'Khách' })
        .expect(201)
    ).body;
    expect(order).toMatchObject({ status: 'WAITING_CONTACT', snapshot: { quote: { total: 1_805_000 }, priceSource: 'CATALOG' } });

    // The admin sees it, calls, confirms and hands it off.
    const admin = bearer((await loginAs(app, 'quanli@example.test')).token);
    const listed = (await request(server()).get('/orders').set(...admin).expect(200)).body;
    expect(listed.map((o: { id: string }) => o.id)).toContain(order.id);
    const act = (who: readonly [string, string], body: object) =>
      request(server()).post(`/orders/${order.id}/actions`).set(...who).send(body).expect(200);
    await act(admin, { action: 'CONFIRM', note: 'Khách xác nhận qua điện thoại', revision: 1 });
    await act(admin, { action: 'HANDOFF', note: 'In trong tuần', revision: 2 });
    const stats = (await request(server()).get('/admin/stats').set(...admin).expect(200)).body;
    expect(stats.revenue).toBeGreaterThanOrEqual(1_805_000);

    // The workshop sees what to print, with the three views and no price, and receives it.
    const workshop = bearer((await loginAs(app, 'xuong@example.test')).token);
    const toPrint = (await request(server()).get(`/orders/${order.id}`).set(...workshop).expect(200)).body;
    expect(toPrint.snapshot).not.toHaveProperty('quote');
    expect(toPrint.design.views.map((v: { type: string }) => v.type).sort()).toEqual(['BACK', 'CLOSE_UP', 'FRONT']);
    await act(workshop, { action: 'RECEIVE', note: 'Xưởng đã nhận', revision: 3 });

    // The customer sees the order as received.
    const mine = (await request(server()).get(`/orders/${order.id}`).set(...customer).expect(200)).body;
    expect(mine.status).toBe('RECEIVED');
    expect(mine.events.map((e: { action: string }) => e.action)).toEqual(['CREATED', 'CONFIRM', 'HANDOFF', 'RECEIVE']);
  });
});
