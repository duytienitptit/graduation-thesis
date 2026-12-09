import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '../generated/prisma/enums.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';
import { recordTestDeposit } from '../testing/paid-deposit.js';

const PATTERN = /^FAX-\d{8}-\d{4,}$/;
const SPECS = {
  product: { id: 'printed-shirt', name: 'Áo in hình', shirtType: 'PRINTED' },
  colour: { id: 'white', name: 'Trắng', hex: '#ffffff' },
  material: { id: 'cotton', name: 'Cotton' },
  size: 'M',
  quantity: 2,
};
const SNAPSHOT = {
  ...SPECS,
  quote: { quantity: 2, unitPrice: 95000, total: 190000, discountPercent: 0 },
  priceSource: 'CATALOG',
};
type Person = { id: string; token: string };
describe('Database-assigned internal order references', () => {
  let app: INestApplication;
  let db: PrismaService;
  let customer: Person;
  let other: Person;
  let admin: Person;
  let workshop: Person;
  const users: string[] = [];
  const auth = (p = customer) => ['Authorization', `Bearer ${p.token}`] as const;
  async function person(role: Role) {
    const email = `codes-${randomUUID()}@qa.test`;
    const p = await db.user.create({
      data: { email, name: 'Internal-code test', role, passwordHash: NO_PASSWORD },
    });
    users.push(p.id);
    return { id: p.id, token: (await loginAs(app, email)).token };
  }
  async function locked(p = customer) {
    const s = await db.designSession.create({
      data: { customerId: p.id, status: 'LOCKED', specSnapshot: SPECS },
    });
    return db.lockedProduct.create({ data: { sessionId: s.id } });
  }
  async function stored(date: string, p = customer) {
    const lock = await locked(p);
    return db.order.create({
      data: {
        lockedProductId: lock.id,
        customerId: p.id,
        phone: '0000000000',
        snapshot: SNAPSHOT,
        originalSnapshot: SNAPSHOT,
        createdAt: new Date(date),
      },
    });
  }
  beforeAll(async () => {
    app = (
      await Test.createTestingModule({ imports: [AppModule] }).compile()
    ).createNestApplication();
    await app.init();
    db = app.get(PrismaService);
    customer = await person(Role.CUSTOMER);
    other = await person(Role.CUSTOMER);
    admin = await person(Role.ADMIN);
    workshop = await person(Role.PRODUCTION);
  });
  afterAll(async () => {
    await db.order.deleteMany({ where: { customerId: { in: users } } });
    await db.lockedProduct.deleteMany({ where: { session: { customerId: { in: users } } } });
    await db.designSession.deleteMany({ where: { customerId: { in: users } } });
    await db.session.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await app.close();
  });
  it('uses Vietnam dates, including the UTC-to-local midnight boundary', async () => {
    const before = await stored('2088-05-06T16:59:59.999Z');
    const after = await stored('2088-05-06T17:00:00.000Z');
    expect(before.code).toMatch(/^FAX-20880506-\d{4,}$/);
    expect(after.code).toMatch(/^FAX-20880507-\d{4,}$/);
    expect(after.code).toMatch(PATTERN);
  });
  it('allocates one global counter for all customers on the same day', async () => {
    const a = await stored('2088-06-10T02:00:00Z');
    const b = await stored('2088-06-10T03:00:00Z', other);
    expect(Number(b.code.split('-')[2])).toBe(Number(a.code.split('-')[2]) + 1);
  });
  it('does not issue duplicate references under concurrent inserts', async () => {
    const orders = await Promise.all(
      Array.from({ length: 24 }, () => stored('2088-07-15T02:00:00Z')),
    );
    expect(new Set(orders.map((o) => o.code)).size).toBe(24);
    for (const o of orders) expect(o.code).toMatch(/^FAX-20880715-\d{4,}$/);
    const suffixes = orders.map((o) => Number(o.code.split('-')[2])).sort((a, b) => a - b);
    for (let i = 1; i < suffixes.length; i++) expect(suffixes[i]).toBe(suffixes[i - 1] + 1);
  });
  it('expands beyond four digits without truncation or collisions', async () => {
    await db.orderCodeCounter.upsert({
      where: { day: '20881231' },
      create: { day: '20881231', lastValue: 9999 },
      update: { lastValue: { increment: 10000 } },
    });
    const order = await stored('2088-12-31T02:00:00Z');
    expect(order.code).toMatch(/^FAX-20881231-\d{5,}$/);
    expect(Number(order.code.split('-')[2])).toBeGreaterThan(9999);
  });
  it('rolls the number allocation back with a failed order transaction', async () => {
    const lock = await locked();
    const before = await db.orderCodeCounter.findUnique({ where: { day: '20880720' } });
    await expect(
      db.$transaction(async (tx) => {
        await tx.order.create({
          data: {
            lockedProductId: lock.id,
            customerId: customer.id,
            phone: '0000000000',
            snapshot: SNAPSHOT,
            originalSnapshot: SNAPSHOT,
            createdAt: new Date('2088-07-20T02:00:00Z'),
          },
        });
        throw new Error('Owned rollback test');
      }),
    ).rejects.toThrow('Owned rollback test');
    const after = await db.orderCodeCounter.findUnique({ where: { day: '20880720' } });
    expect(after?.lastValue ?? 0).toBe(before?.lastValue ?? 0);
    expect(await db.order.findUnique({ where: { lockedProductId: lock.id } })).toBeNull();
  });
  it('keeps an assigned code stable through updates and refuses manual replacement', async () => {
    const order = await stored('2088-08-10T02:00:00Z');
    await expect(
      db.order.update({ where: { id: order.id }, data: { code: 'FAX-20880810-9999' } }),
    ).rejects.toThrow();
    const changed = await db.order.update({
      where: { id: order.id },
      data: { status: 'CALLBACK', note: 'Owned status fixture' },
    });
    expect(changed.code).toBe(order.code);
    expect(changed.id).toBe(order.id);
  });
  it('returns the same reference to each permitted role and supports workshop search', async () => {
    const lock = await locked();
    await recordTestDeposit(app, lock.id);
    const post = () =>
      request(app.getHttpServer())
        .post('/orders')
        .set(...auth())
        .send({
          lockedProductId: lock.id,
          phone: '0000000000',
          contactName: 'QA customer',
          deliveryAddress: 'QA address, no actual shipment',
          code: 'MANUAL-OVERRIDE',
        });
    const created = (await post().expect(201)).body;
    expect(created.code).toMatch(PATTERN);
    expect(created.code).not.toBe('MANUAL-OVERRIDE');
    await post().expect(409);
    for (const viewer of [customer, admin]) {
      const found = (
        await request(app.getHttpServer())
          .get(`/orders/${created.id}`)
          .set(...auth(viewer))
          .expect(200)
      ).body;
      expect(found.code).toBe(created.code);
    }
    await request(app.getHttpServer())
      .get(`/orders/${created.id}`)
      .set(...auth(other))
      .expect(404);
    await db.order.update({ where: { id: created.id }, data: { status: 'HANDED_OFF' } });
    const production = (
      await request(app.getHttpServer())
        .get(`/orders/${created.id}`)
        .set(...auth(workshop))
        .expect(200)
    ).body;
    expect(production.code).toBe(created.code);
    expect(production.snapshot.quote).toBeUndefined();
    const matched = (
      await request(app.getHttpServer())
        .get(`/orders/workshop?search=${created.code.toLowerCase()}`)
        .set(...auth(admin))
        .expect(200)
    ).body;
    expect(matched.total).toBe(1);
    expect(matched.items[0]).toMatchObject({ id: created.id, code: created.code });
  });
  it('pages production orders in batches of 20 without overlaps while other roles keep larger pages', async () => {
    const inserted = await Promise.all(
      Array.from({ length: 25 }, async () => {
        const order = await stored('2099-09-01T01:00:00Z');
        return db.order.update({ where: { id: order.id }, data: { status: 'HANDED_OFF' } });
      }),
    );
    const first = (
      await request(app.getHttpServer())
        .get('/orders?page=1')
        .set(...auth(workshop))
        .expect(200)
    ).body;
    const second = (
      await request(app.getHttpServer())
        .get('/orders?page=2')
        .set(...auth(workshop))
        .expect(200)
    ).body;
    expect(first).toHaveLength(20);
    expect(second.length).toBeLessThanOrEqual(20);
    const firstIds = first.map((o: { id: string }) => o.id);
    const secondIds = second.map((o: { id: string }) => o.id);
    expect(firstIds.some((id: string) => secondIds.includes(id))).toBe(false);
    const combined = new Set([...firstIds, ...secondIds]);
    for (const order of inserted) expect(combined.has(order.id)).toBe(true);
    const managers = (
      await request(app.getHttpServer())
        .get('/orders?page=1')
        .set(...auth(admin))
        .expect(200)
    ).body;
    expect(managers.length).toBeGreaterThan(20);
    expect(managers.length).toBeLessThanOrEqual(50);
  });

  it('returns accurate production page counts, global filters and no price details', async () => {
    await request(app.getHttpServer()).get('/orders/production').expect(401);
    for (const viewer of [customer, admin])
      await request(app.getHttpServer())
        .get('/orders/production')
        .set(...auth(viewer))
        .expect(403);
    const code = (
      await db.order.findFirstOrThrow({ where: { customerId: customer.id, status: 'HANDED_OFF' } })
    ).code;
    const get = async (query = '') =>
      (
        await request(app.getHttpServer())
          .get(`/orders/production?${query}`)
          .set(...auth(workshop))
          .expect(200)
      ).body;
    const first = await get();
    const second = await get('page=2');
    expect(first.pageSize).toBe(20);
    expect(first.items).toHaveLength(20);
    expect(first.total).toBe(
      await db.order.count({
        where: {
          status: { in: ['HANDED_OFF', 'RECEIVED', 'IN_PRODUCTION', 'PRODUCED', 'SHIPPED'] },
        },
      }),
    );
    expect(second.total).toBe(first.total);
    expect(second.items.length).toBeLessThanOrEqual(20);
    expect(
      first.items.some((a: { id: string }) =>
        second.items.some((b: { id: string }) => a.id === b.id),
      ),
    ).toBe(false);
    for (const item of [...first.items, ...second.items]) {
      expect(item.snapshot.quote).toBeUndefined();
      expect(item.depositAmount).toBeUndefined();
    }
    const found = await get(`search=${code.toLowerCase()}`);
    expect(found.total).toBe(1);
    expect(found.items[0].code).toBe(code);
    const none = await get('search=impossible-qa-order-code');
    expect(none.total).toBe(0);
    expect(none.items).toEqual([]);
    await request(app.getHttpServer())
      .get('/orders/production?status=WAITING_CONTACT')
      .set(...auth(workshop))
      .expect(400);
  });
});
