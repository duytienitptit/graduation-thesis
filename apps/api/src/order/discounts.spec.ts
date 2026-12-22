import { randomUUID, createHmac, randomInt } from 'node:crypto';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '../generated/prisma/enums.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';
import { SepayGateway } from './sepay.gateway.js';

const BANK = {
  bankCode: 'VCB',
  bankGateway: 'Vietcombank',
  accountNumber: '0000000000',
  accountName: 'TEST ONLY',
  secret: 'coupon-test-signing-secret-not-a-bank-key',
  environment: 'sandbox',
  qrConfigured: true,
  configured: true,
};
const SHIPPING = {
  contactName: 'Khách kiểm thử mã',
  phone: '0000000000',
  deliveryAddress: 'Địa chỉ kiểm thử, không giao hàng thật',
};
type Person = { id: string; token: string };
describe('Admin codes, customer entry and discounted deposit (no real funds)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let customer: Person;
  let other: Person;
  let admin: Person;
  let designer: Person;
  let workshop: Person;
  const users: string[] = [];
  const receipts: string[] = [];
  const productId = `coupon-${randomUUID()}`;
  const server = () => app.getHttpServer();
  const auth = (p = customer) => ['Authorization', `Bearer ${p.token}`] as const;
  const apply = (id: string, code: string, p = customer) =>
    request(server())
      .post(`/deposits/${id}/coupon`)
      .set(...auth(p))
      .send({ code });
  const status = (id: string, p = customer) =>
    request(server())
      .get(`/deposits/${id}`)
      .set(...auth(p));
  const begin = (id: string, total: number, p = customer) =>
    request(server())
      .post(`/deposits/${id}/start`)
      .set(...auth(p))
      .send({ ...SHIPPING, expectedTotal: total });
  async function person(role: Role) {
    const email = `${randomUUID()}@coupon.test`;
    const user = await db.user.create({
      data: { email, name: `Coupon test ${role}`, role, passwordHash: NO_PASSWORD },
    });
    users.push(user.id);
    return { id: user.id, token: (await loginAs(app, email)).token };
  }
  async function locked(p = customer) {
    const s = await db.designSession.create({
      data: {
        customerId: p.id,
        status: 'LOCKED',
        specSnapshot: {
          product: { id: productId, name: 'Áo kiểm thử', shirtType: 'PRINTED' },
          colour: { id: 'white', name: 'Trắng', hex: '#ffffff' },
          material: { id: 'cotton', name: 'Cotton' },
          size: 'M',
          quantity: 2,
        },
      },
    });
    return (await db.lockedProduct.create({ data: { sessionId: s.id } })).id;
  }
  const payload = (changes = {}) => ({
    code: `QA-${randomUUID().replaceAll('-', '').toUpperCase()}`,
    kind: 'PERCENT',
    value: 10,
    maxUses: 1,
    ...changes,
  });
  async function coupon(changes = {}) {
    return (
      await request(server())
        .post('/discount-codes')
        .set(...auth(admin))
        .send(payload(changes))
        .expect(201)
    ).body;
  }
  async function pay(code: string, amount: number) {
    const id = randomInt(1, 2 ** 48);
    receipts.push(`SEPAY:${id}`);
    const body = {
      id,
      gateway: BANK.bankGateway,
      accountNumber: BANK.accountNumber,
      code: null,
      content: code,
      transferType: 'in',
      transferAmount: amount,
      referenceCode: `TEST-${randomUUID()}`,
    };
    const raw = JSON.stringify(body);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const sig = createHmac('sha256', BANK.secret).update(`${timestamp}.${raw}`).digest('hex');
    return request(server())
      .post('/deposits/sepay/webhook')
      .set('Content-Type', 'application/json')
      .set('X-SePay-Timestamp', timestamp)
      .set('X-SePay-Signature', `sha256=${sig}`)
      .send(raw);
  }
  beforeAll(async () => {
    app = (
      await Test.createTestingModule({ imports: [AppModule] }).compile()
    ).createNestApplication({ rawBody: true });
    await app.init();
    db = app.get(PrismaService);
    customer = await person(Role.CUSTOMER);
    other = await person(Role.CUSTOMER);
    admin = await person(Role.ADMIN);
    designer = await person(Role.DESIGNER);
    workshop = await person(Role.PRODUCTION);
    await db.product.create({
      data: {
        id: productId,
        name: 'Áo kiểm thử',
        shirtType: 'PRINTED',
        basePrice: 95000,
        colours: [{ id: 'white', name: 'Trắng', hex: '#ffffff', price: 0 }],
        materials: [{ id: 'cotton', name: 'Cotton', price: 0 }],
        sizes: [{ id: 'M', name: 'M', price: 0 }],
        discounts: [],
      },
    });
  });
  beforeEach(() => {
    jest.spyOn(app.get(SepayGateway), 'settings').mockReturnValue(BANK);
    const config = app.get(ConfigService);
    const get = config.get.bind(config);
    jest
      .spyOn(config, 'get')
      .mockImplementation((key: string) => (key === 'DEPOSIT_PROVIDER' ? 'sepay' : get(key)));
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  afterAll(async () => {
    await db.bankWebhookReceipt.deleteMany({ where: { id: { in: receipts } } });
    await db.order.deleteMany({ where: { customerId: { in: users } } });
    await db.lockedProduct.deleteMany({ where: { session: { customerId: { in: users } } } });
    await db.discountCode.deleteMany({ where: { createdById: { in: users } } });
    await db.designSession.deleteMany({ where: { customerId: { in: users } } });
    await db.session.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.product.delete({ where: { id: productId } });
    await app.close();
  });
  it('allows only managers to create, list and stop codes', async () => {
    const created = await coupon();
    for (const p of [customer, other, designer, workshop]) {
      await request(server())
        .post('/discount-codes')
        .set(...auth(p))
        .send(payload())
        .expect(403);
      await request(server())
        .get('/discount-codes')
        .set(...auth(p))
        .expect(403);
      await request(server())
        .patch(`/discount-codes/${created.id}`)
        .set(...auth(p))
        .send({ active: false })
        .expect(403);
    }
    await request(server()).get('/discount-codes').expect(401);
    await request(server())
      .patch(`/discount-codes/${created.id}`)
      .set(...auth(admin))
      .send({ active: false })
      .expect(200);
    expect(
      (
        await request(server())
          .get('/discount-codes')
          .set(...auth(admin))
          .expect(200)
      ).body.items,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: created.id,
          active: false,
          reservedUses: 0,
          redeemedUses: 0,
        }),
      ]),
    );
  });
  it('normalizes custom codes and rejects duplicates, invalid values and expired creation', async () => {
    const raw = `qa_${randomUUID().slice(0, 8)}`;
    const created = await coupon({ code: ` ${raw} ` });
    expect(created.code).toBe(raw.toUpperCase());
    expect(
      (
        await request(server())
          .post('/discount-codes')
          .set(...auth(admin))
          .send(payload({ code: raw }))
          .expect(409)
      ).body.code,
    ).toBe('coupon-code-taken');
    for (const change of [
      { value: 0 },
      { value: 100 },
      { value: 101 },
      { value: 1.2 },
      { maxUses: 0 },
      { code: 'a' },
      { code: 'space code' },
      { kind: 'OTHER' },
      { minimumTotal: -1 },
      { expiresAt: new Date(Date.now() - 10000).toISOString() },
    ])
      await request(server())
        .post('/discount-codes')
        .set(...auth(admin))
        .send(payload(change))
        .expect(400);
  });
  it.each([
    { kind: 'PERCENT', value: 10, total: 171000, deposit: 51300, discount: 19000 },
    { kind: 'FIXED', value: 50000, total: 140000, deposit: 42000, discount: 50000 },
  ])('uses the server discount before calculating 30%: $kind', async (test) => {
    const c = await coupon({ kind: test.kind, value: test.value });
    const id = await locked();
    const applied = (await apply(id, c.code.toLowerCase()).expect(201)).body;
    expect(applied).toMatchObject({
      total: test.total,
      deposit: test.deposit,
      remaining: test.total - test.deposit,
      coupon: { code: c.code, subtotal: 190000, discountAmount: test.discount },
      canChangeCoupon: true,
    });
    expect(await db.discountReservation.count({ where: { discountCodeId: c.id } })).toBe(0);
    const payment = (await begin(id, test.total).expect(201)).body;
    expect(new URL(payment.qrUrl).searchParams.get('amount')).toBe(String(test.deposit));
    const record = await db.depositPayment.findUniqueOrThrow({ where: { id: payment.paymentId } });
    expect(record).toMatchObject({ total: test.total, amount: test.deposit });
    expect((record.snapshot as any).coupon.code).toBe(c.code);
    expect(await db.discountReservation.count({ where: { discountCodeId: c.id } })).toBe(1);
  });
  it('caps a percentage on a small order so the deposit stays payable', async () => {
    const c = await coupon({ value: 99 });
    const id = await locked();
    expect((await apply(id, c.code).expect(201)).body).toMatchObject({
      total: 3331,
      deposit: 1000,
      canPay: true,
      coupon: { subtotal: 190000, discountAmount: 186669 },
    });
    await begin(id, 3331).expect(201);
  });
  it('validates ownership and does not trust client prices or discount amounts', async () => {
    const id = await locked();
    const c = await coupon();
    await apply(id, c.code, other).expect(404);
    await apply(id, c.code, admin).expect(403);
    const before = (
      await request(server())
        .get(`/deposits/${id}?discount=100&total=1`)
        .set(...auth())
        .expect(200)
    ).body;
    expect(before.total).toBe(190000);
    const applied = (
      await request(server())
        .post(`/deposits/${id}/coupon`)
        .set(...auth())
        .send({ code: c.code, value: 99, total: 1 })
        .expect(201)
    ).body;
    expect(applied.total).toBe(171000);
    await begin(id, 1).expect(409);
    expect(await db.discountReservation.count({ where: { discountCodeId: c.id } })).toBe(0);
  });
  it('can replace or remove a code before QR creation without consuming a use', async () => {
    const id = await locked();
    const a = await coupon();
    const b = await coupon({ kind: 'FIXED', value: 10000 });
    await apply(id, a.code).expect(201);
    await apply(id, b.code).expect(201);
    const removed = (
      await request(server())
        .delete(`/deposits/${id}/coupon`)
        .set(...auth())
        .expect(200)
    ).body;
    expect(removed).toMatchObject({ coupon: null, couponCode: null, total: 190000 });
    expect(
      await db.discountReservation.count({ where: { discountCodeId: { in: [a.id, b.id] } } }),
    ).toBe(0);
  });
  it.each([
    { kind: 'FIXED', value: 190000 },
    { kind: 'FIXED', value: 189000 },
    { minimumTotal: 200000 },
  ])('rejects reductions that cannot be used for this checkout: %j', async (change) => {
    const id = await locked();
    const c = await coupon(change);
    await apply(id, c.code).expect(409);
    expect((await status(id).expect(200)).body.total).toBe(190000);
  });
  it('handles disabled and expired selections, allowing the customer to remove them', async () => {
    const id = await locked();
    const c = await coupon();
    await apply(id, c.code).expect(201);
    await db.discountCode.update({
      where: { id: c.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await status(id).expect(200)).body).toMatchObject({
      couponIssue: 'coupon-invalid',
      canPay: false,
      couponCode: c.code,
    });
    await begin(id, 171000).expect(409);
    expect(await db.discountReservation.count({ where: { discountCodeId: c.id } })).toBe(0);
    await request(server())
      .delete(`/deposits/${id}/coupon`)
      .set(...auth())
      .expect(200);
    const disabled = await coupon();
    await request(server())
      .patch(`/discount-codes/${disabled.id}`)
      .set(...auth(admin))
      .send({ active: false })
      .expect(200);
    await apply(id, disabled.code).expect(409);
  });
  it('does not oversubscribe the last use when two customers create QRs simultaneously', async () => {
    const a = await locked();
    const b = await locked(other);
    const c = await coupon();
    await apply(a, c.code).expect(201);
    await apply(b, c.code, other).expect(201);
    const responses = await Promise.all([begin(a, 171000), begin(b, 171000, other)]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await db.discountReservation.count({ where: { discountCodeId: c.id } })).toBe(1);
    const losing = responses[0].status === 409 ? { id: a, p: customer } : { id: b, p: other };
    expect((await status(losing.id, losing.p).expect(200)).body).toMatchObject({
      couponIssue: 'coupon-exhausted',
      canPay: false,
    });
  });
  it('allows one use per customer and counts a retried pending QR only once', async () => {
    const a = await locked();
    const b = await locked();
    const c = await coupon({ maxUses: 10 });
    await apply(a, c.code).expect(201);
    await apply(b, c.code).expect(201);
    const responses = await Promise.all([begin(a, 171000), begin(b, 171000)]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    const winner = responses[0].status === 201 ? a : b;
    const first = (await status(winner).expect(200)).body;
    const retried = (await begin(winner, 171000).expect(201)).body;
    expect(retried.paymentId).toBe(first.paymentId);
    expect(await db.discountReservation.count({ where: { discountCodeId: c.id } })).toBe(1);
  });
  it('lets one customer use a reusable code on several orders, up to its total uses', async () => {
    const c = await coupon({ maxUses: 2 });
    await db.discountCode.update({ where: { id: c.id }, data: { reusable: true } });
    for (let i = 0; i < 2; i++) {
      const id = await locked();
      await apply(id, c.code).expect(201);
      await begin(id, 171000).expect(201);
    }
    expect(await db.discountReservation.count({ where: { discountCodeId: c.id } })).toBe(2);
    const refused = await apply(await locked(), c.code).expect(409);
    expect(refused.body.code).toBe('coupon-exhausted');
  });
  it('drops an unpaid QR so the customer can change the code and get a new QR', async () => {
    const cancel = (id: string, paymentId: string, p = customer) =>
      request(server())
        .post(`/deposits/${id}/cancel`)
        .set(...auth(p))
        .send({ paymentId });
    const id = await locked();
    const c = await coupon();
    await apply(id, c.code).expect(201);
    const old = (await begin(id, 171000).expect(201)).body;
    expect(old).toMatchObject({ canChangeCoupon: false, canCancelQr: true });
    await cancel(id, old.paymentId, other).expect(404);
    await cancel(id, randomUUID()).expect(404);
    const reopened = (await cancel(id, old.paymentId).expect(200)).body;
    expect(reopened).toMatchObject({
      status: 'UNPAID',
      canChangeCoupon: true,
      canCancelQr: false,
      qrUrl: null,
      paymentId: null,
      coupon: null,
      couponCode: null,
      total: 190000,
    });
    // The code's only use is free again.
    expect(await db.discountReservation.count({ where: { discountCodeId: c.id } })).toBe(0);

    const better = await coupon({ value: 20 });
    await apply(id, better.code).expect(201);
    const next = (await begin(id, 152000).expect(201)).body;
    expect(next).toMatchObject({ status: 'PENDING', total: 152000, deposit: 45600 });
    expect(next.paymentCode).not.toBe(old.paymentCode);
    // A second click on an old page must not drop the new QR.
    expect((await cancel(id, old.paymentId).expect(200)).body.paymentId).toBe(next.paymentId);

    // Money sent to the old QR is kept for a manager and creates no order.
    await pay(old.paymentCode, 51300);
    expect(
      await db.bankWebhookReceipt.findFirst({ where: { paymentId: old.paymentId } }),
    ).toMatchObject({ outcome: 'REVIEW', reason: 'cancelled-qr' });
    expect((await status(id).expect(200)).body).toMatchObject({ status: 'PENDING', orderId: null });

    await pay(next.paymentCode, 45600);
    expect((await status(id).expect(200)).body).toMatchObject({
      status: 'PAID',
      total: 152000,
      canCancelQr: false,
      orderId: expect.any(String),
    });
    expect((await cancel(id, next.paymentId).expect(409)).body.code).toBe(
      'deposit-not-cancellable',
    );
  });
  it('freezes coupon and total after QR creation, even when the manager stops the code', async () => {
    const id = await locked();
    const c = await coupon();
    await apply(id, c.code).expect(201);
    const payment = (await begin(id, 171000).expect(201)).body;
    await apply(id, c.code).expect(409);
    await request(server())
      .delete(`/deposits/${id}/coupon`)
      .set(...auth())
      .expect(409);
    await request(server())
      .patch(`/discount-codes/${c.id}`)
      .set(...auth(admin))
      .send({ active: false })
      .expect(200);
    expect((await status(id).expect(200)).body).toMatchObject({
      total: 171000,
      deposit: 51300,
      coupon: { code: c.code },
      canChangeCoupon: false,
    });
    await pay(payment.paymentCode, 57000);
    expect((await status(id).expect(200)).body.status).toBe('PENDING');
    await pay(payment.paymentCode, 51300);
    const paid = (await status(id).expect(200)).body;
    expect(paid).toMatchObject({ status: 'PAID', orderId: expect.any(String), total: 171000 });
    expect(
      (await db.discountReservation.findUniqueOrThrow({ where: { lockedProductId: id } }))
        .redeemedAt,
    ).not.toBeNull();
    const details = (
      await request(server())
        .get(`/orders/${paid.orderId}`)
        .set(...auth(admin))
        .expect(200)
    ).body;
    expect(details.snapshot).toMatchObject({
      quote: { total: 171000 },
      coupon: { code: c.code, discountAmount: 19000 },
    });
    expect(details.balanceDue).toBe(119700);
    const adjusted = (
      await request(server())
        .post(`/orders/${paid.orderId}/actions`)
        .set(...auth(admin))
        .send({
          action: 'ADJUST',
          revision: 1,
          note: 'Sửa địa chỉ sau khi chốt cọc',
          deliveryAddress: 'Địa chỉ kiểm thử đã xác nhận',
        })
        .expect(200)
    ).body;
    expect(adjusted.snapshot.quote.total).toBe(171000);
    await request(server())
      .post(`/orders/${paid.orderId}/actions`)
      .set(...auth(admin))
      .send({
        action: 'ADJUST',
        revision: adjusted.revision,
        note: 'Không đổi số lượng sau cọc',
        quantity: 1,
      })
      .expect(409);
    await db.order.update({ where: { id: paid.orderId }, data: { status: 'HANDED_OFF' } });
    const production = (
      await request(server())
        .get(`/orders/${paid.orderId}`)
        .set(...auth(workshop))
        .expect(200)
    ).body;
    expect(production.snapshot.coupon).toBeUndefined();
    expect(production.snapshot.quote).toBeUndefined();
  });
});
