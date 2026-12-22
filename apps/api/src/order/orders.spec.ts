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
import { recordTestDeposit } from '../testing/paid-deposit.js';
import { waitFor } from '../testing/wait-for.js';
import { MailPort } from '../integrations/mail/mail.port.js';
import { CatalogPort } from '../integrations/catalog/catalog.port.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { orderSnapshot } from './order-snapshot.js';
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
  const get = (person: Person, path: string) =>
    request(server())
      .get(path)
      .set(...bearer(person));
  const post = (person: Person, path: string, body: object) =>
    request(server())
      .post(path)
      .set(...bearer(person))
      .send(body);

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
    const id = (await prisma.lockedProduct.create({ data: { sessionId: session.id } })).id;
    await recordTestDeposit(app, id);
    return id;
  }

  async function order(owner = customer, specs = SPECS, legacy = false) {
    if (legacy) {
      const lockedProductId = await lockedProduct(owner, specs);
      const snapshot = orderSnapshot(
        specs,
        await app.get(CatalogPort).getProduct(specs.product.id),
      );
      const saved = await prisma.order.create({
        data: {
          lockedProductId,
          customerId: owner.id,
          phone: '0912 345 678',
          contactName: 'Chị Lan',
          deliveryAddress: 'Số 12, đường Kiểm Thử, phường Mẫu, TP. Hồ Chí Minh',
          note: 'Gọi sau 18 giờ',
          snapshot: snapshot as never,
          originalSnapshot: snapshot as never,
          events: {
            create: {
              actorId: owner.id,
              action: 'CREATED',
              note: 'Gọi sau 18 giờ',
              data: snapshot as never,
            },
          },
        },
      });
      return (await get(owner, `/orders/${saved.id}`).expect(200)).body;
    }
    const res = await post(owner, '/orders', {
      lockedProductId: await lockedProduct(owner, specs),
      phone: '0912 345 678',
      contactName: 'Chị Lan',
      deliveryAddress: 'Số 12, đường Kiểm Thử, phường Mẫu, TP. Hồ Chí Minh',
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
        deliveryAddress: 'Số 12, đường Kiểm Thử, phường Mẫu, TP. Hồ Chí Minh',
        note: 'Gọi sau 18 giờ',
      });
      expect(created.snapshot).toEqual({
        product: SPECS.product,
        colour: SPECS.colour,
        material: SPECS.material,
        size: 'M',
        quantity: 2,
        quote: expect.objectContaining({ unitPrice: 145_000, total: 290_000 }),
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

    it('keeps that a team kit takes its colours from the design', async () => {
      const kit = await order(customer, { ...SPECS, colourFromDesign: true });
      expect(kit.snapshot.colourFromDesign).toBe(true);
      expect((await order()).snapshot.colourFromDesign).toBeUndefined();
    });

    it('takes one order per locked product, only from its owner', async () => {
      const lockedProductId = await lockedProduct(customer);
      const body = { lockedProductId, phone: '0912345678' };
      await post(otherCustomer, '/orders', body).expect(403);
      await post(designer, '/orders', body).expect(403);
      await post(customer, '/orders', { ...body, lockedProductId: crypto.randomUUID() }).expect(
        404,
      );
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
      const gone = await order(customer, {
        ...SPECS,
        colour: { id: 'pink', name: 'Hồng', hex: '#f9a8d4' },
      });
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
      const created = await order(
        customer,
        { ...unpriced, colour: { ...SPECS.colour, id: 'pink' } },
        true,
      );
      expect(created.snapshot).toMatchObject({ quote: null, priceSource: 'NONE' });

      const refused = await act(admin, created.id, {
        action: 'CONFIRM',
        note: 'Khách đồng ý',
        revision: 1,
      });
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
      await act(admin, created.id, { action: 'CONFIRM', note: 'Khách đồng ý', revision: 2 }).expect(
        200,
      );
    });
  });

  describe('lists', () => {
    it('shows customers their own, admins all, production only handed-off orders', async () => {
      const mine = await order();
      const theirs = await order(otherCustomer);

      const own = (await get(customer, '/orders').expect(200)).body as {
        id: string;
        imageUrl?: string | null;
      }[];
      const ownIds = own.map((o) => o.id);
      expect(ownIds).toContain(mine.id);
      expect(ownIds).not.toContain(theirs.id);
      // The customer's list shows the approved front view, like the order page.
      const front = (await get(customer, `/orders/${mine.id}`).expect(200)).body.design.views.find(
        (v: { type: string }) => v.type === 'FRONT',
      );
      expect(new URL(own.find((o) => o.id === mine.id)!.imageUrl!).pathname).toBe(
        new URL(front.imageUrl).pathname,
      );

      const all = (await get(admin, '/orders').expect(200)).body;
      expect(all.find((o: { id: string }) => o.id === theirs.id).customer).toMatchObject({
        id: otherCustomer.id,
      });
      expect(all[0]).not.toHaveProperty('imageUrl');

      const handed = (await get(production, '/orders').expect(200)).body;
      expect(
        handed.every((o: { status: string }) =>
          ['HANDED_OFF', 'RECEIVED', 'IN_PRODUCTION', 'PRODUCED', 'SHIPPED'].includes(o.status),
        ),
      ).toBe(true);
      await get(production, `/orders/${mine.id}`).expect(404);
      await get(otherCustomer, `/orders/${mine.id}`).expect(404);
      await get(designer, '/orders').expect(403);
    });
  });

  describe('the call and the handoff', () => {
    it('goes from the call to production, keeping every step in the history', async () => {
      const gateway = app.get(RealtimeGateway);
      const toRole = jest.spyOn(gateway, 'emitToRole');
      const { id } = await order(customer, SPECS, true);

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
        deliveryAddress: 'Số 25, đường Mẫu, phường Kiểm Thử, Hà Nội',
        colourId: 'black',
      }).expect(200);
      expect(adjusted.body).toMatchObject({
        status: 'NEGOTIATING',
        revision: 3,
        nextContactAt: null,
        phone: '0987 654 321',
        deliveryAddress: 'Số 25, đường Mẫu, phường Kiểm Thử, Hà Nội',
        snapshot: {
          colour: SPECS.colour,
          size: 'XL',
          quantity: 30,
          quote: { unitPrice: 85_000, total: 2_550_000 },
          priceSource: 'ADMIN',
        },
        originalSnapshot: { size: 'M', quantity: 2 },
      });

      const confirmed = await act(admin, id, {
        action: 'CONFIRM',
        note: 'Khách chốt',
        revision: 3,
      }).expect(200);
      expect(confirmed.body).toMatchObject({
        status: 'CONFIRMED',
        revision: 4,
        confirmedRevision: 4,
      });

      toRole.mockClear();
      await act(production, id, { action: 'HANDOFF', note: 'In gấp', revision: 4 }).expect(403);
      await act(admin, id, { action: 'HANDOFF', note: 'In gấp trước thứ Sáu', revision: 4 }).expect(
        200,
      );
      expect(toRole).toHaveBeenCalledWith(Role.PRODUCTION, ORDER_EVENT, {
        orderId: id,
        status: 'HANDED_OFF',
      });

      // Production sees print specs and handoff/production history, with recipient details, without call notes or prices.
      const printed = (await get(production, `/orders/${id}`).expect(200)).body;
      expect(printed).toEqual({
        id,
        code: expect.stringMatching(/^FAX-\d{8}-\d{4,}$/),
        status: 'HANDED_OFF',
        revision: 5,
        phone: '0987 654 321',
        contactName: 'Chị Lan',
        deliveryAddress: 'Số 25, đường Mẫu, phường Kiểm Thử, Hà Nội',
        handoffNote: 'In gấp trước thứ Sáu',
        events: [expect.objectContaining({ action: 'HANDOFF', note: 'In gấp trước thứ Sáu' })],
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        snapshot: {
          product: SPECS.product,
          colour: SPECS.colour,
          material: SPECS.material,
          size: 'XL',
          quantity: 30,
        },
        design: expect.objectContaining({
          answers: expect.objectContaining({ shirt_text: 'MÈO CON' }),
          views: [expect.objectContaining({ type: 'FRONT' })],
        }),
      });

      await act(admin, id, { action: 'RECEIVE', note: 'Đã nhận', revision: 5 }).expect(403);
      // The workshop receives with the revision its own view gives.
      await act(production, id, {
        action: 'RECEIVE',
        note: 'Xưởng đã nhận',
        revision: printed.revision,
      }).expect(200);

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
      expect(seen[2]).toEqual({
        id: expect.any(String),
        action: 'ADJUST',
        createdAt: expect.any(String),
      });
    });

    it('refuses a step made from an older revision', async () => {
      const { id } = await order();
      await act(admin, id, {
        action: 'CALLBACK',
        note: 'Máy bận',
        revision: 1,
        nextContactAt: tomorrow(),
      }).expect(200);
      const stale = await act(admin, id, { action: 'CANCEL', note: 'Khách hủy', revision: 1 });
      expect(stale.status).toBe(409);
      expect(stale.body.code).toBe('stale-revision');
    });

    it('allows each step only from the right status', async () => {
      const { id } = await order();
      const early = await act(admin, id, { action: 'HANDOFF', note: 'Chưa chốt', revision: 1 });
      expect(early.body.code).toBe('wrong-status');
      await act(admin, id, { action: 'CANCEL', note: 'Khách không đặt nữa', revision: 1 }).expect(
        200,
      );
      const late = await act(admin, id, { action: 'CONFIRM', note: 'Khách đổi ý', revision: 2 });
      expect(late.status).toBe(409);
      expect(late.body.code).toBe('wrong-status');
    });

    it('changes only to a size the product has, and needs a note', async () => {
      const { id } = await order();
      const size = await act(admin, id, {
        action: 'ADJUST',
        note: 'Đổi size',
        revision: 1,
        size: '9XL',
      });
      expect(size.status).toBe(400);
      expect(size.body.code).toBe('bad-size');
      await act(admin, id, { action: 'CANCEL', note: '', revision: 1 }).expect(400);
    });

    it('keeps the unit price when only the quantity changes', async () => {
      const { id } = await order(customer, SPECS, true);
      const res = await act(admin, id, {
        action: 'ADJUST',
        note: 'Thêm áo',
        revision: 1,
        quantity: 5,
      }).expect(200);
      expect(res.body.snapshot).toMatchObject({
        quantity: 5,
        quote: { unitPrice: 145_000, quantity: 5, total: 725_000 },
        priceSource: 'CATALOG',
      });
    });
  });

  describe('workshop production and shipping', () => {
    async function handedOrder() {
      const created = await order();
      await act(admin, created.id, {
        action: 'CONFIRM',
        note: 'Chăm sóc khách hàng trao đổi riêng',
        revision: 1,
      }).expect(200);
      return (
        await act(admin, created.id, {
          action: 'HANDOFF',
          note: 'In đúng mẫu đã duyệt',
          revision: 2,
        }).expect(200)
      ).body;
    }

    it('receives, manufactures, completes and ships; all roles retain the final status and history', async () => {
      const toUser = jest.spyOn(app.get(RealtimeGateway), 'emitToUser');
      const toRole = jest.spyOn(app.get(RealtimeGateway), 'emitToRole');
      let current = await handedOrder();
      const stats = (await get(admin, '/admin/stats').expect(200)).body;
      const steps = [
        ['RECEIVE', 'RECEIVED'],
        ['START_PRODUCTION', 'IN_PRODUCTION'],
        ['COMPLETE_PRODUCTION', 'PRODUCED'],
        ['SHIP', 'SHIPPED'],
      ];
      for (const [action, status] of steps) {
        current = (
          await act(production, current.id, {
            action,
            note: `Xưởng cập nhật ${status}`,
            revision: current.revision,
          }).expect(200)
        ).body;
        expect(current.status).toBe(status);
        expect(current.snapshot).not.toHaveProperty('quote');
        const monitored = (await get(admin, `/orders/workshop?search=${current.id}`).expect(200))
          .body;
        expect(monitored.total).toBe(1);
        expect(monitored.counts[status]).toBe(1);
        expect(monitored.items[0]).toMatchObject({
          id: current.id,
          status,
          handedOffAt: expect.any(String),
          lastWorkshopUpdate: {
            action,
            actor: { role: 'PRODUCTION' },
            note: `Xưởng cập nhật ${status}`,
          },
        });
        for (const viewer of [customer, admin, production]) {
          const detail = (await get(viewer, `/orders/${current.id}`).expect(200)).body;
          expect(detail.status).toBe(status);
        }
        const list = (await get(production, '/orders').expect(200)).body;
        expect(list).toEqual(
          expect.arrayContaining([expect.objectContaining({ id: current.id, status })]),
        );
        expect(toUser).toHaveBeenCalledWith(customer.id, ORDER_EVENT, {
          orderId: current.id,
          status,
        });
        expect(toRole).toHaveBeenCalledWith(Role.ADMIN, ORDER_EVENT, {
          orderId: current.id,
          status,
        });
        expect(toRole).toHaveBeenCalledWith(Role.PRODUCTION, ORDER_EVENT, {
          orderId: current.id,
          status,
        });
        const after = (await get(admin, '/admin/stats').expect(200)).body;
        expect(after.confirmedOrders).toBe(stats.confirmedOrders);
        expect(after.revenue).toBe(stats.revenue);
      }
      const workshop = (await get(production, `/orders/${current.id}`).expect(200)).body;
      expect(workshop.events.map((event: { action: string }) => event.action)).toEqual([
        'HANDOFF',
        ...steps.map(([action]) => action),
      ]);
      expect(workshop).toHaveProperty('phone', '0912 345 678');
      expect(workshop).toHaveProperty('contactName', 'Chị Lan');
      expect(workshop).toHaveProperty(
        'deliveryAddress',
        'Số 12, đường Kiểm Thử, phường Mẫu, TP. Hồ Chí Minh',
      );
      expect(workshop).not.toHaveProperty('customer');
      expect(workshop).not.toHaveProperty('originalSnapshot');
      expect(JSON.stringify(workshop)).not.toContain('Chăm sóc khách hàng trao đổi riêng');
      for (const event of workshop.events) {
        expect(event).toHaveProperty('note');
        expect(event).toHaveProperty('createdAt');
        expect(event).not.toHaveProperty('data');
      }
      const mine = (await get(customer, `/orders/${current.id}`).expect(200)).body;
      expect(mine.events.map((event: { action: string }) => event.action)).toEqual([
        'CREATED',
        'CONFIRM',
        'HANDOFF',
        ...steps.map(([action]) => action),
      ]);
      expect(mine.events.every((event: object) => !('note' in event) && !('actor' in event))).toBe(
        true,
      );
      for (const [action] of steps) {
        await act(production, current.id, {
          action,
          note: 'Không được xử lí lại',
          revision: current.revision,
        }).expect(409);
      }
      await get(otherCustomer, `/orders/${current.id}`).expect(404);
    });

    it('downloads an approved view image named after the order, for production and admins only', async () => {
      const read = jest
        .spyOn(app.get(FilesPort), 'readImage')
        .mockResolvedValue({ mimeType: 'image/png', data: Buffer.from('png-bytes') });
      try {
        const handed = await handedOrder();
        const detail = (await get(production, `/orders/${handed.id}`).expect(200)).body;
        const fileId: string = detail.design.views[0].fileId;
        const path = `/orders/${handed.id}/views/${fileId}/file`;

        const res = await get(production, path).expect(200);
        expect(res.headers['content-type']).toBe('image/png');
        expect(res.headers['content-disposition']).toBe(
          `attachment; filename="${detail.code}-mat-truoc.png"`,
        );
        expect(Buffer.from(res.body).toString()).toBe('png-bytes');
        await get(admin, path).expect(200);
        await get(customer, path).expect(403);

        // A file that is not one of this order's approved views.
        await get(production, `/orders/${handed.id}/views/${crypto.randomUUID()}/file`).expect(404);
        // An order the workshop has not received yet.
        const early = await order();
        const earlyFile = (await get(admin, `/orders/${early.id}`).expect(200)).body.design.views[0]
          .fileId;
        await get(production, `/orders/${early.id}/views/${earlyFile}/file`).expect(404);
      } finally {
        read.mockRestore();
      }
    });

    it('allows only production staff to update the workshop stages', async () => {
      const current = await handedOrder();
      for (const who of [admin, customer, designer]) {
        for (const action of ['RECEIVE', 'START_PRODUCTION', 'COMPLETE_PRODUCTION', 'SHIP']) {
          await act(who, current.id, {
            action,
            note: 'Sai vai trò',
            revision: current.revision,
          }).expect(403);
        }
      }
      await request(server())
        .post(`/orders/${current.id}/actions`)
        .send({ action: 'RECEIVE', note: 'Chưa đăng nhập', revision: current.revision })
        .expect(401);
      expect((await get(admin, `/orders/${current.id}`).expect(200)).body.status).toBe(
        'HANDED_OFF',
      );
    });

    it('blocks skipped stages, blank notes and changes before handoff', async () => {
      let current = await order();
      for (const action of ['RECEIVE', 'START_PRODUCTION', 'COMPLETE_PRODUCTION', 'SHIP']) {
        await act(production, current.id, {
          action,
          note: 'Chưa được bàn giao',
          revision: 1,
        }).expect(404);
      }
      current = await handedOrder();
      for (const action of ['START_PRODUCTION', 'COMPLETE_PRODUCTION', 'SHIP']) {
        await act(production, current.id, {
          action,
          note: 'Chưa tiếp nhận',
          revision: current.revision,
        }).expect(409);
      }
      await act(production, current.id, {
        action: 'RECEIVE',
        note: '  ',
        revision: current.revision,
      }).expect(400);
      current = (
        await act(production, current.id, {
          action: 'RECEIVE',
          note: 'Đã nhận hồ sơ',
          revision: current.revision,
        }).expect(200)
      ).body;
      await act(production, current.id, {
        action: 'SHIP',
        note: 'Chưa sản xuất',
        revision: current.revision,
      }).expect(409);
      current = (
        await act(production, current.id, {
          action: 'START_PRODUCTION',
          note: 'Bắt đầu in áo',
          revision: current.revision,
        }).expect(200)
      ).body;
      await act(production, current.id, {
        action: 'SHIP',
        note: 'Chưa hoàn thành',
        revision: current.revision,
      }).expect(409);
    });

    it('allows just one concurrent transition and refuses a stale revision', async () => {
      let current = await handedOrder();
      current = (
        await act(production, current.id, {
          action: 'RECEIVE',
          note: 'Tiếp nhận hồ sơ',
          revision: current.revision,
        }).expect(200)
      ).body;
      const stale = await act(production, current.id, {
        action: 'START_PRODUCTION',
        note: 'Trang cũ',
        revision: current.revision - 1,
      });
      expect(stale.status).toBe(409);
      expect(stale.body.code).toBe('stale-revision');
      const concurrent = await Promise.all(
        [1, 2].map(() =>
          act(production, current.id, {
            action: 'START_PRODUCTION',
            note: 'Bắt đầu sản xuất',
            revision: current.revision,
          }),
        ),
      );
      expect(concurrent.map((response) => response.status).sort()).toEqual([200, 409]);
      const detail = (await get(production, `/orders/${current.id}`).expect(200)).body;
      expect(detail.status).toBe('IN_PRODUCTION');
      expect(detail.revision).toBe(current.revision + 1);
      expect(
        detail.events.filter((event: { action: string }) => event.action === 'START_PRODUCTION'),
      ).toHaveLength(1);
    });
  });

  describe('delivery information', () => {
    it('preserves legacy blank addresses and validates a supplied address', async () => {
      const lockedProductId = await lockedProduct(customer);
      await post(customer, '/orders', {
        lockedProductId,
        phone: '0912345678',
        deliveryAddress: 'abc',
      }).expect(400);
      await post(customer, '/orders', {
        lockedProductId,
        phone: '0912345678',
        deliveryAddress: 'x'.repeat(501),
      }).expect(400);
      const legacy = await post(customer, '/orders', {
        lockedProductId,
        phone: '0912345678',
      }).expect(201);
      expect(legacy.body.deliveryAddress).toBe('');
      const address = 'Số 88, đường Kiểm Thử, phường Mẫu, Hà Nội';
      const adjusted = await act(admin, legacy.body.id, {
        action: 'ADJUST',
        note: 'Khách cung cấp địa chỉ nhận hàng',
        revision: 1,
        deliveryAddress: `  ${address}  `,
      }).expect(200);
      expect(adjusted.body.deliveryAddress).toBe(address);
      const own = (await get(customer, `/orders/${legacy.body.id}`).expect(200)).body;
      expect(own.deliveryAddress).toBe(address);
      await get(otherCustomer, `/orders/${legacy.body.id}`).expect(404);
    });
  });

  describe('manager workshop monitoring', () => {
    it('requires an administrator, including for counts and customer information', async () => {
      await request(server()).get('/orders/workshop').expect(401);
      for (const who of [customer, otherCustomer, designer, production]) {
        await get(who, '/orders/workshop').expect(403);
      }
      await get(admin, '/orders/workshop?status=WAITING_CONTACT').expect(400);
      await get(admin, '/orders/workshop?sort=unknown').expect(400);
      await get(admin, `/orders/workshop?search=${'x'.repeat(121)}`).expect(400);
    });

    it('filters before pagination, counts all matching stages, and excludes orders not handed off', async () => {
      const marker = `monitor-${crypto.randomUUID()}`;
      const statuses = [
        ...Array.from({ length: 51 }, () => 'HANDED_OFF' as const),
        'RECEIVED',
        'IN_PRODUCTION',
        'PRODUCED',
        'SHIPPED',
        'WAITING_CONTACT',
        'CONFIRMED',
        'CANCELLED',
      ] as const;
      const fixtures = statuses.map((status, i) => ({
        id: crypto.randomUUID(),
        sessionId: crypto.randomUUID(),
        lockedId: crypto.randomUUID(),
        status,
        updatedAt: new Date(Date.UTC(2020, 0, 1, 0, i)),
      }));
      const snapshot = { ...SPECS, priceSource: 'SAVED' };
      await prisma.$transaction(async (tx) => {
        await tx.designSession.createMany({
          data: fixtures.map((row) => ({
            id: row.sessionId,
            customerId: customer.id,
            status: 'LOCKED',
            specSnapshot: SPECS as never,
          })),
        });
        await tx.lockedProduct.createMany({
          data: fixtures.map((row) => ({ id: row.lockedId, sessionId: row.sessionId })),
        });
        await tx.order.createMany({
          data: fixtures.map((row) => ({
            id: row.id,
            lockedProductId: row.lockedId,
            customerId: customer.id,
            status: row.status,
            contactName: marker,
            phone: '0000000000',
            snapshot: snapshot as never,
            originalSnapshot: snapshot as never,
            updatedAt: row.updatedAt,
          })),
        });
      });
      const first = (await get(admin, `/orders/workshop?search=${marker}`).expect(200)).body;
      const second = (await get(admin, `/orders/workshop?search=${marker}&page=2`).expect(200))
        .body;
      expect(first).toMatchObject({
        total: 55,
        page: 1,
        pageSize: 50,
        counts: { HANDED_OFF: 51, RECEIVED: 1, IN_PRODUCTION: 1, PRODUCED: 1, SHIPPED: 1 },
      });
      expect(first.items).toHaveLength(50);
      expect(second.items).toHaveLength(5);
      expect(first.items[0].id).toBe(fixtures[0].id);
      const ids = [...first.items, ...second.items].map((row: { id: string }) => row.id);
      expect(new Set(ids).size).toBe(55);
      expect(ids).toEqual(fixtures.slice(0, 55).map((row) => row.id));
      const handed = (
        await get(admin, `/orders/workshop?search=${marker}&status=HANDED_OFF&page=2`).expect(200)
      ).body;
      expect(handed.total).toBe(51);
      expect(handed.items).toHaveLength(1);
      expect(handed.counts).toEqual(first.counts);
      const received = (
        await get(admin, `/orders/workshop?search=${marker}&status=RECEIVED`).expect(200)
      ).body;
      expect(received.items.map((row: { id: string }) => row.id)).toEqual([fixtures[51].id]);
      expect(received.items[0]).toHaveProperty('phone');
      const newest = (await get(admin, `/orders/workshop?search=${marker}&sort=newest`).expect(200))
        .body;
      expect(newest.items[0].id).toBe(fixtures[54].id);
      const empty = (await get(admin, `/orders/workshop?search=${marker}-missing`).expect(200))
        .body;
      expect(empty.total).toBe(0);
      expect(Object.values(empty.counts).every((value) => value === 0)).toBe(true);
    });

    it('searches product names without case sensitivity, and also accepts order IDs and phone numbers', async () => {
      const marker = `WorkshopProduct-${crypto.randomUUID()}`;
      const created = await order(customer, {
        ...SPECS,
        product: { ...SPECS.product, name: marker },
      });
      await act(admin, created.id, {
        action: 'CONFIRM',
        note: 'Khách xác nhận',
        revision: 1,
      }).expect(200);
      await act(admin, created.id, { action: 'HANDOFF', note: 'Đủ hồ sơ', revision: 2 }).expect(
        200,
      );
      for (const term of [marker.toUpperCase(), created.id]) {
        const result = (await get(admin, `/orders/workshop?search=${term}`).expect(200)).body;
        expect(result.total).toBe(1);
        expect(result.items[0].id).toBe(created.id);
      }
      const phone = (await get(admin, '/orders/workshop?search=0912%20345%20678').expect(200)).body;
      expect(phone.items.map((row: { id: string }) => row.id)).toContain(created.id);
    });
  });

  describe("the customer's own check", () => {
    const reply = (who: Person, id: string, body: object) => post(who, `/orders/${id}/reply`, body);

    it('emails the order with a link to its page and gives the customer a day', async () => {
      const mail = jest.spyOn(app.get(MailPort), 'send').mockResolvedValue();
      const before = Date.now();
      const created = await order();
      await waitFor(() => mail.mock.calls.length > 0);
      expect(mail).toHaveBeenCalledTimes(1);
      const sent = mail.mock.calls[0][0];
      const email = (await prisma.user.findUniqueOrThrow({ where: { id: customer.id } })).email;
      expect(sent.to).toBe(email);
      expect(sent.subject).toBe(`Xác nhận đơn ${created.code} — FaxTech`);
      expect(sent.text).toContain(`/orders/${created.id}#xac-nhan`);
      expect(sent.text).toContain('Đã cọc');
      expect(sent.html).toContain('Đơn đúng, xác nhận');
      expect(sent.html).toContain('Cần sửa');
      expect(sent.html).not.toContain('<script');

      const due = new Date(created.confirmDueAt).getTime();
      expect(due - before).toBeGreaterThanOrEqual(86_400_000 - 1000);
      expect(due - Date.now()).toBeLessThanOrEqual(86_400_000);
      expect(created).toMatchObject({ customerCheck: 'WAITING', customerReply: null });
    });

    it('lets the manager confirm a self-confirmed order without a call', async () => {
      const created = await order();
      const confirmed = (
        await reply(customer, created.id, { reply: 'CONFIRMED', revision: 1 }).expect(200)
      ).body;
      expect(confirmed).toMatchObject({
        status: 'WAITING_CONTACT',
        revision: 2,
        customerReply: 'CONFIRMED',
        customerCheck: 'CONFIRMED',
      });
      expect(confirmed.customerRepliedAt).toEqual(expect.any(String));
      await reply(customer, created.id, { reply: 'CONFIRMED', revision: 2 })
        .expect(409)
        .expect(({ body }) => expect(body.code).toBe('already-replied'));

      const seen = (await get(admin, `/orders/${created.id}`).expect(200)).body;
      expect(seen.customerCheck).toBe('CONFIRMED');
      expect(seen.events.at(-1)).toMatchObject({
        action: 'CUSTOMER_CONFIRMED',
        note: 'Khách tự xác nhận đơn đúng.',
      });
      const done = (
        await act(admin, created.id, {
          action: 'CONFIRM',
          note: 'Khách đã tự xác nhận qua email',
          revision: 2,
        }).expect(200)
      ).body;
      expect(done).toMatchObject({
        status: 'CONFIRMED',
        confirmedRevision: 3,
        customerCheck: null,
      });
      await reply(customer, created.id, { reply: 'CHANGES', revision: 3 }).expect(409);
    });

    it('puts the order on the phone path when the customer asks for changes', async () => {
      const created = await order();
      await reply(customer, created.id, { reply: 'CONFIRMED', revision: 1 }).expect(200);
      // Still possible after "Đơn đúng", until the manager confirms.
      const changed = (
        await reply(customer, created.id, {
          reply: 'CHANGES',
          revision: 2,
          note: '  Đổi sang size L  ',
        }).expect(200)
      ).body;
      expect(changed).toMatchObject({
        status: 'NEGOTIATING',
        customerReply: 'CHANGES',
        customerCheck: 'CHANGES',
      });
      const seen = (await get(admin, `/orders/${created.id}`).expect(200)).body;
      expect(seen.events.at(-1)).toMatchObject({
        action: 'CUSTOMER_CHANGES',
        note: 'Đổi sang size L',
      });
      // The customer sees what happened, not the notes.
      const own = (await get(customer, `/orders/${created.id}`).expect(200)).body;
      expect(own.events.at(-1)).toEqual({
        id: expect.any(String),
        action: 'CUSTOMER_CHANGES',
        createdAt: expect.any(String),
      });
      await reply(customer, created.id, { reply: 'CONFIRMED', revision: 3 })
        .expect(409)
        .expect(({ body }) => expect(body.code).toBe('wrong-status'));

      // The manager's change after the call replaces the customer's answer.
      const adjusted = (
        await act(admin, created.id, {
          action: 'ADJUST',
          note: 'Đã gọi, đổi size L',
          revision: 3,
          size: 'L',
        }).expect(200)
      ).body;
      expect(adjusted).toMatchObject({ customerReply: null, customerCheck: null });
    });

    it('lets only the owner answer the order they saw', async () => {
      const created = await order();
      await reply(otherCustomer, created.id, { reply: 'CONFIRMED', revision: 1 }).expect(404);
      await reply(admin, created.id, { reply: 'CONFIRMED', revision: 1 }).expect(403);
      await reply(customer, created.id, { reply: 'MAYBE', revision: 1 }).expect(400);
      await reply(customer, created.id, {
        reply: 'CHANGES',
        revision: 1,
        note: 'x'.repeat(1001),
      }).expect(400);
      await act(admin, created.id, {
        action: 'CALLBACK',
        note: 'Khách bận',
        revision: 1,
        nextContactAt: tomorrow(),
      }).expect(200);
      // Once the shop has called, the answer goes by phone.
      await reply(customer, created.id, { reply: 'CONFIRMED', revision: 2 })
        .expect(409)
        .expect(({ body }) => expect(body.code).toBe('wrong-status'));

      const fresh = await order();
      await act(admin, fresh.id, {
        action: 'ADJUST',
        note: 'Sửa địa chỉ',
        revision: 1,
        deliveryAddress: 'Số 34, đường Kiểm Thử, phường Mẫu, TP. Hồ Chí Minh',
      }).expect(200);
      await reply(customer, fresh.id, { reply: 'CONFIRMED', revision: 1 }).expect(409);

      // Orders from before this step have no due time: phoned as before.
      const legacy = await order(customer, SPECS, true);
      expect(legacy).toMatchObject({ confirmDueAt: null, customerCheck: null });
      await reply(customer, legacy.id, { reply: 'CONFIRMED', revision: 1 })
        .expect(409)
        .expect(({ body }) => expect(body.code).toBe('wrong-status'));
    });

    it('asks the manager to phone after a day without an answer', async () => {
      const created = await order();
      await prisma.order.update({
        where: { id: created.id },
        data: { confirmDueAt: new Date(Date.now() - 1000) },
      });
      expect((await get(admin, `/orders/${created.id}`).expect(200)).body.customerCheck).toBe(
        'OVERDUE',
      );
      const listed = (await get(admin, '/orders').expect(200)).body.find(
        (row: { id: string }) => row.id === created.id,
      );
      expect(listed?.customerCheck).toBe('OVERDUE');
      // A late answer still counts.
      const late = (
        await reply(customer, created.id, { reply: 'CONFIRMED', revision: 1 }).expect(200)
      ).body;
      expect(late.customerCheck).toBe('CONFIRMED');
    });
  });
});
