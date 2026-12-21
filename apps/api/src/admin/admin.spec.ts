import { afterAll, afterEach, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';

type Person = { id: string; email: string; token: string };

const PRODUCT = {
  name: 'Áo polo thử',
  shirtType: 'PRINTED',
  description: 'Áo polo cho công ty',
  basePrice: 150_000,
  colours: [{ id: 'white', name: 'Trắng', hex: '#FFFFFF', price: 0 }],
  materials: [{ id: 'pique', name: 'Cá sấu', price: 20_000 }],
  sizes: [
    { id: 'M', name: 'M', price: 0 },
    { id: '2XL', name: '2XL', price: 10_000 },
  ],
  discounts: [{ minQuantity: 10, percent: 10 }],
  active: true,
};

describe('admin', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Person;
  let customer: Person;
  const userIds: string[] = [];
  const productIds: string[] = [];

  const server = () => app.getHttpServer();
  const as = (who: Person) => ['Authorization', `Bearer ${who.token}`] as const;
  const get = (who: Person, path: string) =>
    request(server())
      .get(path)
      .set(...as(who));
  const send = (method: 'post' | 'patch', who: Person, path: string, body: object) =>
    request(server())
      [method](path)
      .set(...as(who))
      .send(body);

  async function person(role: Role, designer?: { state: 'FREE' | 'BUSY' | 'PAUSED' }) {
    const email = `${crypto.randomUUID()}@admin.test`;
    const user = await prisma.user.create({
      data: {
        passwordHash: NO_PASSWORD,
        email,
        name: `Người ${role}`,
        role,
        ...(designer ? { designer: { create: { state: designer.state } } } : {}),
      },
    });
    userIds.push(user.id);
    return { id: user.id, email, token: (await loginAs(app, email)).token };
  }

  const update = (id: string, body: object) =>
    send('patch', admin, `/admin/users/${id}`, {
      name: 'Tên mới',
      role: 'CUSTOMER',
      active: true,
      ...body,
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    admin = await person(Role.ADMIN);
    customer = await person(Role.CUSTOMER);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    const created = await prisma.user.findMany({ where: { email: { endsWith: '@admin.test' } } });
    const ids = [...new Set([...userIds, ...created.map((user) => user.id)])];
    await prisma.order.deleteMany({ where: { customerId: { in: ids } } });
    await prisma.task.deleteMany({ where: { customerId: { in: ids } } });
    await prisma.designVersion.deleteMany({ where: { session: { customerId: { in: ids } } } });
    await prisma.fileObject.deleteMany({ where: { ownerId: { in: ids } } });
    await prisma.lockedProduct.deleteMany({ where: { session: { customerId: { in: ids } } } });
    await prisma.aiJob.deleteMany({ where: { customerId: { in: ids } } });
    await prisma.designSession.deleteMany({ where: { customerId: { in: ids } } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await prisma.designerProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.session.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
    await app.close();
  });

  it('is for admins only', async () => {
    for (const path of [
      '/admin/stats',
      '/admin/users',
      '/admin/products',
      '/admin/ai-jobs',
      '/admin/logs',
    ]) {
      await get(customer, path).expect(403);
      await request(server()).get(path).expect(401);
      await get(admin, path).expect(200);
    }
  });

  describe('accounts', () => {
    it('creates an account with a role and a password it can log in with', async () => {
      const email = `${crypto.randomUUID()}@admin.test`;
      const res = await send('post', admin, '/admin/users', {
        name: ' Designer Mới ',
        email: email.toUpperCase(),
        password: 'mat-khau-dai-du',
        role: 'DESIGNER',
      }).expect(201);
      expect(res.body).toMatchObject({
        email,
        name: 'Designer Mới',
        role: 'DESIGNER',
        active: true,
        designer: { state: 'FREE' },
      });
      await request(server())
        .post('/auth/login')
        .send({ email, password: 'mat-khau-dai-du' })
        .expect(200);

      const log = await prisma.auditLog.findFirst({ where: { entityId: res.body.id } });
      expect(log).toMatchObject({ actorId: admin.id, action: 'USER_CREATED' });
      expect(JSON.stringify(log!.data)).not.toContain('mat-khau');
    });

    it('refuses a taken email and a short password', async () => {
      const taken = await send('post', admin, '/admin/users', {
        name: 'Ai Đó',
        email: customer.email,
        password: 'mat-khau-dai-du',
        role: 'CUSTOMER',
      }).expect(409);
      expect(taken.body.code).toBe('email-taken');
      await send('post', admin, '/admin/users', {
        name: 'Ai Đó',
        email: `${crypto.randomUUID()}@admin.test`,
        password: 'ngan',
        role: 'CUSTOMER',
      }).expect(400);
    });

    it('changes an account, logs it out and closes its live connections', async () => {
      const someone = await person(Role.CUSTOMER);
      const disconnect = jest.spyOn(app.get(RealtimeGateway), 'disconnectUser');
      const res = await update(someone.id, { name: 'Xưởng Hai', role: 'PRODUCTION' }).expect(200);
      expect(res.body).toMatchObject({ name: 'Xưởng Hai', role: 'PRODUCTION', designer: null });
      await get(someone, '/auth/me').expect(401);
      expect(disconnect).toHaveBeenCalledWith(someone.id);
      expect(
        await prisma.auditLog.count({ where: { entityId: someone.id, action: 'USER_UPDATED' } }),
      ).toBe(1);
    });

    it('finds accounts by part of the name or email', async () => {
      const someone = await person(Role.CUSTOMER);
      const name = `Trần Tìm ${someone.id}`;
      await prisma.user.update({ where: { id: someone.id }, data: { name } });
      const ids = async (q: string) => {
        const res = await get(admin, `/admin/users?q=${encodeURIComponent(q)}`).expect(200);
        return res.body.map((user: { id: string }) => user.id);
      };
      expect(await ids(` ${name.toUpperCase()} `)).toEqual([someone.id]);
      expect(await ids(someone.email.slice(0, 30))).toEqual([someone.id]);
      expect(await ids('khong-co-ai-ten-nay')).toEqual([]);
      expect((await ids('')).length).toBeGreaterThan(1);
    });

    it('sets a temporary password, logs the account out and records it without the password', async () => {
      const someone = await person(Role.CUSTOMER);
      await prisma.passwordReset.create({
        data: {
          hash: crypto.randomUUID(),
          userId: someone.id,
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
      const disconnect = jest.spyOn(app.get(RealtimeGateway), 'disconnectUser');
      const res = await send('post', admin, `/admin/users/${someone.id}/password`, {
        password: 'mat-khau-tam-1',
      }).expect(200);
      expect(res.body).toMatchObject({ id: someone.id });
      expect(res.body).not.toHaveProperty('passwordHash');

      await get(someone, '/auth/me').expect(401);
      expect(disconnect).toHaveBeenCalledWith(someone.id);
      expect(await prisma.passwordReset.count({ where: { userId: someone.id } })).toBe(0);
      await request(server())
        .post('/auth/login')
        .send({ email: someone.email, password: 'mat-khau-tam-1' })
        .expect(200);

      const logs = await prisma.auditLog.findMany({ where: { entityId: someone.id } });
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({ actorId: admin.id, action: 'PASSWORD_RESET' });
      expect(JSON.stringify(logs)).not.toContain('mat-khau');
    });

    it('resets a password for admins only, with a valid one, and never their own', async () => {
      const someone = await person(Role.CUSTOMER);
      const path = `/admin/users/${someone.id}/password`;
      const password = 'mat-khau-tam-1';
      const staff = [await person(Role.PRODUCTION), await person(Role.DESIGNER), customer];
      for (const who of staff) await send('post', who, path, { password }).expect(403);
      await request(server()).post(path).send({ password }).expect(401);
      for (const bad of ['ngan', 'x'.repeat(129)]) {
        await send('post', admin, path, { password: bad }).expect(400);
      }
      await send('post', admin, `/admin/users/${crypto.randomUUID()}/password`, {
        password,
      }).expect(404);
      const own = await send('post', admin, `/admin/users/${admin.id}/password`, {
        password,
      }).expect(409);
      expect(own.body.code).toBe('own-password');
      await get(admin, '/auth/me').expect(200);
      await get(someone, '/auth/me').expect(200);
    });

    it('pauses a free designer who is switched off or moved to another role', async () => {
      const off = await person(Role.DESIGNER, { state: 'FREE' });
      await update(off.id, { role: 'DESIGNER', active: false }).expect(200);
      const moved = await person(Role.DESIGNER, { state: 'FREE' });
      await update(moved.id, { role: 'CUSTOMER' }).expect(200);
      const states = await prisma.designerProfile.findMany({
        where: { userId: { in: [off.id, moved.id] } },
      });
      expect(states.map((profile) => profile.state)).toEqual(['PAUSED', 'PAUSED']);
    });

    it('refuses to switch off or move a designer who holds a task', async () => {
      const busy = await person(Role.DESIGNER, { state: 'BUSY' });
      for (const change of [{ role: 'DESIGNER', active: false }, { role: 'CUSTOMER' }]) {
        const res = await update(busy.id, change).expect(409);
        expect(res.body.code).toBe('designer-has-task');
      }
      await get(busy, '/auth/me').expect(200);
    });

    it('checks the tasks themselves, not only the Busy state', async () => {
      const holder = await person(Role.DESIGNER, { state: 'FREE' });
      const profile = await prisma.designerProfile.findUniqueOrThrow({
        where: { userId: holder.id },
      });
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
      await prisma.task.create({
        data: {
          sessionId: session.id,
          customerId: customer.id,
          requirement: 'Thử',
          referenceVersionId: version.id,
          status: 'ASSIGNED',
          designerId: profile.id,
        },
      });
      const res = await update(holder.id, { role: 'DESIGNER', active: false }).expect(409);
      expect(res.body.code).toBe('designer-has-task');
    });

    it('gives a new designer a profile', async () => {
      const someone = await person(Role.CUSTOMER);
      const made = await update(someone.id, { role: 'DESIGNER' }).expect(200);
      expect(made.body.designer).toEqual({ state: 'FREE' });
    });

    it('keeps at least one active admin', async () => {
      const other = await person(Role.ADMIN);
      // Switch off every other admin for this test, the seeded one too, and put them back after.
      const others = await prisma.user.findMany({
        where: { role: Role.ADMIN, active: true, id: { notIn: [admin.id, other.id] } },
      });
      await prisma.user.updateMany({
        where: { id: { in: others.map((user) => user.id) } },
        data: { active: false },
      });
      try {
        await update(other.id, { role: 'ADMIN', active: false }).expect(200);
        const last = await update(admin.id, { role: 'CUSTOMER' }).expect(409);
        expect(last.body.code).toBe('last-admin');
      } finally {
        await prisma.user.updateMany({
          where: { id: { in: others.map((user) => user.id) } },
          data: { active: true },
        });
      }
    });

    it('lists accounts with their designer state', async () => {
      const designer = await person(Role.DESIGNER, { state: 'PAUSED' });
      const users = (await get(admin, '/admin/users').expect(200)).body;
      expect(users.find((user: { id: string }) => user.id === designer.id)).toMatchObject({
        role: 'DESIGNER',
        designer: { state: 'PAUSED' },
      });
      expect(users[0]).not.toHaveProperty('passwordHash');
    });
  });

  describe('products', () => {
    async function create(body: object = PRODUCT) {
      const res = await send('post', admin, '/admin/products', body).expect(201);
      productIds.push(res.body.id);
      return res.body;
    }

    it('adds a product that the catalog sells and prices at once', async () => {
      const product = await create();
      expect(product.colours[0].hex).toBe('#ffffff');
      const listed = (await request(server()).get('/catalog/products').expect(200)).body;
      expect(listed.map((p: { id: string }) => p.id)).toContain(product.id);

      const quote = await request(server())
        .post('/catalog/quote')
        .send({
          productId: product.id,
          colourId: 'white',
          materialId: 'pique',
          size: '2XL',
          quantity: 10,
        })
        .expect(200);
      expect(quote.body).toMatchObject({
        listUnitPrice: 180_000,
        discountPercent: 10,
        unitPrice: 162_000,
      });
      expect(
        await prisma.auditLog.count({ where: { entityId: product.id, action: 'PRODUCT_CREATED' } }),
      ).toBe(1);
    });

    it('changes the whole product, and a switched-off one stays in the admin list only', async () => {
      const product = await create();
      const res = await send('patch', admin, `/admin/products/${product.id}`, {
        ...PRODUCT,
        basePrice: 160_000,
        active: false,
      }).expect(200);
      expect(res.body).toMatchObject({ basePrice: 160_000, active: false });

      const listed = (await request(server()).get('/catalog/products')).body;
      expect(listed.map((p: { id: string }) => p.id)).not.toContain(product.id);
      const all = (await get(admin, '/admin/products').expect(200)).body;
      expect(all.map((p: { id: string }) => p.id)).toContain(product.id);
    });

    it.each([
      [
        'a repeated choice id',
        {
          sizes: [
            { id: 'M', name: 'M', price: 0 },
            { id: 'M', name: 'M', price: 0 },
          ],
        },
      ],
      ['a bad colour code', { colours: [{ id: 'red', name: 'Đỏ', hex: 'red', price: 0 }] }],
      ['an empty group', { materials: [] }],
      ['a choice id with spaces', { sizes: [{ id: 'X L', name: 'XL', price: 0 }] }],
      ['an unknown shirt type', { shirtType: 'HAT' }],
      ['a negative price', { basePrice: -1 }],
      ['a discount above 90%', { discounts: [{ minQuantity: 1, percent: 95 }] }],
    ])('refuses %s', async (_, change) => {
      await send('post', admin, '/admin/products', { ...PRODUCT, ...change }).expect(400);
    });

    it('returns 404 for an unknown product, and 403 for customers', async () => {
      await send('patch', admin, '/admin/products/hat', PRODUCT).expect(404);
      await send('post', customer, '/admin/products', PRODUCT).expect(403);
    });
  });

  describe('figures', () => {
    it('counts free designers and the value of confirmed orders', async () => {
      const before = (await get(admin, '/admin/stats').expect(200)).body;
      await person(Role.DESIGNER, { state: 'FREE' });
      const session = await prisma.designSession.create({
        data: { customerId: customer.id, status: 'LOCKED', specSnapshot: {} },
      });
      const locked = await prisma.lockedProduct.create({ data: { sessionId: session.id } });
      const snapshot = { quote: { total: 123_000 } };
      await prisma.order.create({
        data: {
          lockedProductId: locked.id,
          customerId: customer.id,
          phone: '0912345678',
          status: 'HANDED_OFF',
          snapshot,
          originalSnapshot: snapshot,
        },
      });

      const after = (await get(admin, '/admin/stats').expect(200)).body;
      expect(after.freeDesigners).toBe(before.freeDesigners + 1);
      expect(after.designers).toBe(before.designers + 1);
      expect(after.orders).toBe(before.orders + 1);
      expect(after.confirmedOrders).toBe(before.confirmedOrders + 1);
      expect(after.revenue).toBe(before.revenue + 123_000);
      for (const key of [
        'users',
        'designSessions',
        'aiJobs',
        'failedAiJobs',
        'waitingTasks',
        'activeTasks',
        'slowTasks',
      ]) {
        expect(typeof after[key]).toBe('number');
      }
    });

    it('lists AI jobs with their cost as a number, and the audit log with who did it', async () => {
      const session = await prisma.designSession.create({
        data: { customerId: customer.id, specSnapshot: {} },
      });
      const job = await prisma.aiJob.create({
        data: {
          sessionId: session.id,
          customerId: customer.id,
          kind: 'CREATE',
          status: 'FAILED',
          prompt: 'thử',
          error: 'Hết hạn mức',
          costUsd: 0.067,
        },
      });
      const jobs = (await get(admin, '/admin/ai-jobs').expect(200)).body;
      expect(jobs.find((row: { id: string }) => row.id === job.id)).toMatchObject({
        status: 'FAILED',
        error: 'Hết hạn mức',
        costUsd: 0.067,
        customer: { id: customer.id },
      });

      const someone = await person(Role.CUSTOMER);
      await update(someone.id, {}).expect(200);
      const logs = (await get(admin, '/admin/logs').expect(200)).body;
      expect(logs[0]).toMatchObject({
        action: 'USER_UPDATED',
        entityId: someone.id,
        actor: { id: admin.id },
      });
    });
  });
});
