import { afterAll, afterEach, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import type { SpecSnapshot } from '../design/design-session.service.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';
import { ORDER_EVENT } from './orders.service.js';

/** Printed shirt, white, cotton, M: 95,000 VND a shirt in the seeded catalog. */
const SPECS: SpecSnapshot = {
  product: { id: 'printed-shirt', name: 'Áo in hình', shirtType: 'PRINTED' },
  colour: { id: 'white', name: 'Trắng', hex: '#ffffff' },
  material: { id: 'cotton', name: 'Cotton 100%' },
  size: 'M',
  quantity: 2,
  // An older price, so tests can tell the saved price from today's.
  quote: {
    listUnitPrice: 90_000,
    discountPercent: 0,
    unitPrice: 90_000,
    quantity: 2,
    total: 180_000,
    currency: 'VND',
  },
};

type Person = { id: string; token: string };

describe('orders', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let customer: Person;
  let otherCustomer: Person;
  let admin: Person;
  let production: Person;
  let designer: Person;
  const userIds: string[] = [];
  const productIds: string[] = [];

  const server = () => app.getHttpServer();
  const bearer = (person: Person) => ['Authorization', `Bearer ${person.token}`] as const;
  const get = (person: Person, path: string) => request(server()).get(path).set(...bearer(person));
  const post = (person: Person, path: string, body: object) =>
    request(server()).post(path).set(...bearer(person)).send(body);

  async function person(role: Role): Promise<Person> {
    const email = `${crypto.randomUUID()}@orders.test`;
    const user = await prisma.user.create({
      data: { passwordHash: NO_PASSWORD, email, name: `Người ${role}`, role },
    });
    userIds.push(user.id);
    return { id: user.id, token: (await loginAs(app, email)).token };
  }

  /** A locked product with an approved front image, made directly: the design flow has its own tests. */
  async function lockedProduct(owner: Person, specs: SpecSnapshot = SPECS) {
    const session = await prisma.designSession.create({
      data: {
        customerId: owner.id,
        status: 'LOCKED',
        specSnapshot: specs as never,
        answers: { main_image: 'Con mèo', has_text: 'yes', shirt_text: 'MÈO CON' },
      },
    });
    const file = await prisma.fileObject.create({
      data: {
        ownerId: owner.id,
        storageKey: `test/${crypto.randomUUID()}.png`,
        mimeType: 'image/png',
        size: 100,
        purpose: 'AI_IMAGE',
        status: 'READY',
      },
    });
    const version = await prisma.designVersion.create({
      data: { sessionId: session.id, fileId: file.id, source: 'AI' },
    });
    await prisma.productView.create({
      data: { sessionId: session.id, type: 'FRONT', versionId: version.id, status: 'APPROVED' },
    });
    return (await prisma.lockedProduct.create({ data: { sessionId: session.id } })).id;
  }

  async function order(owner = customer, specs = SPECS) {
    const res = await post(owner, '/orders', {
      lockedProductId: await lockedProduct(owner, specs),
      phone: '0912 345 678',
      contactName: 'Chị Lan',
      note: 'Gọi sau 18 giờ',
    }).expect(201);
    return res.body;
  }

  const act = (who: Person, id: string, body: object) => post(who, `/orders/${id}/actions`, body);
  const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    customer = await person(Role.CUSTOMER);
    otherCustomer = await person(Role.CUSTOMER);
    admin = await person(Role.ADMIN);
    production = await person(Role.PRODUCTION);
    designer = await person(Role.DESIGNER);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    const sessions = { session: { customerId: { in: userIds } } };
    await prisma.order.deleteMany({ where: { customerId: { in: userIds } } });
    await prisma.lockedProduct.deleteMany({ where: sessions });
    await prisma.productView.deleteMany({ where: sessions });
    await prisma.designVersion.deleteMany({ where: sessions });
    await prisma.designSession.deleteMany({ where: { customerId: { in: userIds } } });
    await prisma.fileObject.deleteMany({ where: { ownerId: { in: userIds } } });
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
    await app.close();
  });

  describe('ordering', () => {
    it("prices the order from today's catalog and waits for a call", async () => {
      const created = await order();
      expect(created).toMatchObject({
        status: 'WAITING_CONTACT',
        revision: 1,
        phone: '0912 345 678',
        contactName: 'Chị Lan',
        note: 'Gọi sau 18 giờ',
      });
      expect(created.snapshot).toEqual({
        product: SPECS.product,
        colour: SPECS.colour,
        material: SPECS.material,
        size: 'M',
        quantity: 2,
        quote: expect.objectContaining({ unitPrice: 95_000, total: 190_000 }),
        priceSource: 'CATALOG',
      });
      expect(created.originalSnapshot).toEqual(created.snapshot);

      const detail = (await get(customer, `/orders/${created.id}`).expect(200)).body;
      expect(detail.events).toEqual([
        { id: expect.any(String), action: 'CREATED', createdAt: expect.any(String) },
      ]);
      expect(detail.design.views).toEqual([
        expect.objectContaining({ type: 'FRONT', imageUrl: expect.any(String) }),
      ]);
    });

    it('takes one order per locked product, only from its owner', async () => {
      const lockedProductId = await lockedProduct(customer);
      const body = { lockedProductId, phone: '0912345678' };
      await post(otherCustomer, '/orders', body).expect(403);
      await post(designer, '/orders', body).expect(403);
      await post(customer, '/orders', { ...body, lockedProductId: crypto.randomUUID() }).expect(404);
      await post(customer, '/orders', body).expect(201);
      const again = await post(customer, '/orders', body).expect(409);
      expect(again.body.code).toBe('order-exists');
    });

    it.each([['12345'], ['abc 123 456 789'], ['0912 345 678 901 234 5']])(
      'refuses the phone number %s',
      async (phone) => {
        const lockedProductId = await lockedProduct(customer);
        await post(customer, '/orders', { lockedProductId, phone }).expect(400);
      },
    );

    it('keeps the saved price when the catalog no longer offers the specs', async () => {
      const gone = await order(customer, { ...SPECS, colour: { id: 'pink', name: 'Hồng', hex: '#f9a8d4' } });
      expect(gone.snapshot.quote).toEqual(SPECS.quote);
      expect(gone.snapshot.priceSource).toBe('SAVED');

      const id = `off-${crypto.randomUUID()}`;
      productIds.push(id);
      await prisma.product.create({
        data: {
          id,
          name: 'Áo ngừng bán',
          shirtType: 'PRINTED',
          basePrice: 1,
          colours: [{ ...SPECS.colour, price: 0 }],
          materials: [{ ...SPECS.material, price: 0 }],
          sizes: [{ id: 'M', name: 'M', price: 0 }],
          active: false,
        },
      });
      const off = await order(customer, { ...SPECS, product: { ...SPECS.product, id } });
      expect(off.snapshot.priceSource).toBe('SAVED');
    });

    it('takes an order without any price, and confirms only once an admin sets one', async () => {
      const { quote: _, ...unpriced } = SPECS;
      const created = await order(customer, { ...unpriced, colour: { ...SPECS.colour, id: 'pink' } });
      expect(created.snapshot).toMatchObject({ quote: null, priceSource: 'NONE' });

      const refused = await act(admin, created.id, { action: 'CONFIRM', note: 'Khách đồng ý', revision: 1 });
      expect(refused.status).toBe(409);
      expect(refused.body.code).toBe('no-price');

      const priced = await act(admin, created.id, {
        action: 'ADJUST',
        note: 'Báo giá qua điện thoại',
        revision: 1,
        unitPrice: 100_000,
      }).expect(200);
      expect(priced.body.snapshot).toMatchObject({
        quote: { unitPrice: 100_000, total: 200_000 },
        priceSource: 'ADMIN',
      });
      await act(admin, created.id, { action: 'CONFIRM', note: 'Khách đồng ý', revision: 2 }).expect(200);
    });
  });

  describe('lists', () => {
    it('shows customers their own, admins all, production only handed-off orders', async () => {
      const mine = await order();
      const theirs = await order(otherCustomer);

      const ownIds = (await get(customer, '/orders').expect(200)).body.map((o: { id: string }) => o.id);
      expect(ownIds).toContain(mine.id);
      expect(ownIds).not.toContain(theirs.id);

      const all = (await get(admin, '/orders').expect(200)).body;
      expect(all.find((o: { id: string }) => o.id === theirs.id).customer).toMatchObject({
        id: otherCustomer.id,
      });

      const handed = (await get(production, '/orders').expect(200)).body;
      expect(handed.every((o: { status: string }) => ['HANDED_OFF', 'RECEIVED'].includes(o.status))).toBe(
        true,
      );
      await get(production, `/orders/${mine.id}`).expect(404);
      await get(otherCustomer, `/orders/${mine.id}`).expect(404);
      await get(designer, '/orders').expect(403);
    });
  });

  describe('the call and the handoff', () => {
    it('goes from the call to production, keeping every step in the history', async () => {
      const gateway = app.get(RealtimeGateway);
      const toUser = jest.spyOn(gateway, 'emitToUser');
      const toRole = jest.spyOn(gateway, 'emitToRole');
      const { id } = await order();
      expect(toUser).toHaveBeenCalledWith(customer.id, ORDER_EVENT, { orderId: id, status: 'WAITING_CONTACT' });
      expect(toRole).toHaveBeenCalledWith(Role.ADMIN, ORDER_EVENT, { orderId: id, status: 'WAITING_CONTACT' });

      const past = await act(admin, id, {
        action: 'CALLBACK',
        note: 'Không nghe máy',
        revision: 1,
        nextContactAt: new Date(Date.now() - 60_000).toISOString(),
      });
      expect(past.status).toBe(400);
      expect(past.body.code).toBe('callback-time');
      const later = tomorrow();
      const called = await act(admin, id, {
        action: 'CALLBACK',
        note: 'Không nghe máy',
        revision: 1,
        nextContactAt: later,
      }).expect(200);
      expect(called.body).toMatchObject({ status: 'CALLBACK', revision: 2, nextContactAt: later });

      const adjusted = await act(admin, id, {
        action: 'ADJUST',
        note: 'Khách lấy thêm áo, size XL',
        revision: 2,
        size: 'XL',
        quantity: 30,
        unitPrice: 85_000,
        phone: '0987 654 321',
        colourId: 'black',
      }).expect(200);
      expect(adjusted.body).toMatchObject({
        status: 'NEGOTIATING',
        revision: 3,
        nextContactAt: null,
        phone: '0987 654 321',
        snapshot: {
          colour: SPECS.colour,
          size: 'XL',
          quantity: 30,
          quote: { unitPrice: 85_000, total: 2_550_000 },
          priceSource: 'ADMIN',
        },
        originalSnapshot: { size: 'M', quantity: 2 },
      });

      const confirmed = await act(admin, id, { action: 'CONFIRM', note: 'Khách chốt', revision: 3 }).expect(200);
      expect(confirmed.body).toMatchObject({ status: 'CONFIRMED', revision: 4, confirmedRevision: 4 });

      toRole.mockClear();
      await act(production, id, { action: 'HANDOFF', note: 'In gấp', revision: 4 }).expect(403);
      await act(admin, id, { action: 'HANDOFF', note: 'In gấp trước thứ Sáu', revision: 4 }).expect(200);
      expect(toRole).toHaveBeenCalledWith(Role.PRODUCTION, ORDER_EVENT, { orderId: id, status: 'HANDED_OFF' });

      // Production sees what to print, not the price, the customer's contact or the history.
      const printed = (await get(production, `/orders/${id}`).expect(200)).body;
      expect(printed).toEqual({
        id,
        status: 'HANDED_OFF',
        revision: 5,
        handoffNote: 'In gấp trước thứ Sáu',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        snapshot: { product: SPECS.product, colour: SPECS.colour, material: SPECS.material, size: 'XL', quantity: 30 },
        design: expect.objectContaining({
          answers: expect.objectContaining({ shirt_text: 'MÈO CON' }),
          views: [expect.objectContaining({ type: 'FRONT' })],
        }),
      });

      await act(admin, id, { action: 'RECEIVE', note: 'Đã nhận', revision: 5 }).expect(403);
      // The workshop receives with the revision its own view gives.
      await act(production, id, { action: 'RECEIVE', note: 'Xưởng đã nhận', revision: printed.revision }).expect(200);

      const history = (await get(admin, `/orders/${id}`).expect(200)).body.events;
      expect(history.map((event: { action: string }) => event.action)).toEqual([
        'CREATED',
        'CALLBACK',
        'ADJUST',
        'CONFIRM',
        'HANDOFF',
        'RECEIVE',
      ]);
      expect(history[2]).toMatchObject({
        note: 'Khách lấy thêm áo, size XL',
        actor: { role: 'ADMIN' },
        data: expect.objectContaining({ quantity: 30, revision: 3 }),
      });
      const seen = (await get(customer, `/orders/${id}`).expect(200)).body.events;
      expect(seen[2]).toEqual({ id: expect.any(String), action: 'ADJUST', createdAt: expect.any(String) });
    });

    it('refuses a step made from an older revision', async () => {
      const { id } = await order();
      await act(admin, id, { action: 'CALLBACK', note: 'Máy bận', revision: 1, nextContactAt: tomorrow() }).expect(200);
      const stale = await act(admin, id, { action: 'CANCEL', note: 'Khách hủy', revision: 1 });
      expect(stale.status).toBe(409);
      expect(stale.body.code).toBe('stale-revision');
    });

    it('allows each step only from the right status', async () => {
      const { id } = await order();
      const early = await act(admin, id, { action: 'HANDOFF', note: 'Chưa chốt', revision: 1 });
      expect(early.body.code).toBe('wrong-status');
      await act(admin, id, { action: 'CANCEL', note: 'Khách không đặt nữa', revision: 1 }).expect(200);
      const late = await act(admin, id, { action: 'CONFIRM', note: 'Khách đổi ý', revision: 2 });
      expect(late.status).toBe(409);
      expect(late.body.code).toBe('wrong-status');
    });

    it('changes only to a size the product has, and needs a note', async () => {
      const { id } = await order();
      const size = await act(admin, id, { action: 'ADJUST', note: 'Đổi size', revision: 1, size: '9XL' });
      expect(size.status).toBe(400);
      expect(size.body.code).toBe('bad-size');
      await act(admin, id, { action: 'CANCEL', note: '', revision: 1 }).expect(400);
    });

    it('keeps the unit price when only the quantity changes', async () => {
      const { id } = await order();
      const res = await act(admin, id, { action: 'ADJUST', note: 'Thêm áo', revision: 1, quantity: 5 }).expect(200);
      expect(res.body.snapshot).toMatchObject({
        quantity: 5,
        quote: { unitPrice: 95_000, quantity: 5, total: 475_000 },
        priceSource: 'CATALOG',
      });
    });
  });
});
