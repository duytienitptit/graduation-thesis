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
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { SepayGateway } from './sepay.gateway.js';

const BANK = {
  bankCode: 'VCB',
  bankGateway: 'Vietcombank',
  accountNumber: '0000000000',
  accountName: 'TEST ONLY NO REAL PAYMENT',
  secret: 'jest-only-hmac-secret-not-a-bank-key',
  environment: 'sandbox',
  qrConfigured: true,
  configured: true,
};
const SHIPPING = {
  contactName: 'Khách kiểm thử',
  phone: '0000000000',
  deliveryAddress: 'Địa chỉ kiểm thử, không giao hàng thật',
  note: 'Chỉ kiểm thử API',
};

describe('QR deposit → automatically queued order (signed simulated transfers only)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let gateway: SepayGateway;
  let customer: { id: string; token: string };
  let other: { id: string; token: string };
  let admin: { id: string; token: string };
  let workshop: { id: string; token: string };
  const users: string[] = [];
  const receipts = new Set<string>();
  const productId = `qr-${randomUUID()}`;
  const server = () => app.getHttpServer();
  const auth = (u = customer) => ['Authorization', `Bearer ${u.token}`] as const;
  const get = (id: string, u = customer) =>
    request(server())
      .get(`/deposits/${id}`)
      .set(...auth(u));
  const begin = (id: string, changes = {}, u = customer) =>
    request(server())
      .post(`/deposits/${id}/start`)
      .set(...auth(u))
      .send({ expectedTotal: 190000, ...SHIPPING, ...changes });
  async function person(role: Role) {
    const email = `${randomUUID()}@bank-deposit.test`;
    const p = await db.user.create({
      data: { email, name: `Test ${role}`, role, passwordHash: NO_PASSWORD },
    });
    users.push(p.id);
    return { id: p.id, token: (await loginAs(app, email)).token };
  }
  async function locked() {
    const session = await db.designSession.create({
      data: {
        customerId: customer.id,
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
    return (await db.lockedProduct.create({ data: { sessionId: session.id } })).id;
  }
  function transfer(code: string, changes: Record<string, unknown> = {}) {
    const body = {
      id: randomInt(1, 2 ** 48),
      gateway: BANK.bankGateway,
      accountNumber: BANK.accountNumber,
      subAccount: '',
      code: null,
      content: `Thanh toan ${code}`,
      transferType: 'in',
      transferAmount: 57000,
      referenceCode: `TEST-${randomUUID()}`,
      transactionDate: '2026-12-06 12:00:00',
      accumulated: 0,
      ...changes,
    };
    receipts.add(`SEPAY:${body.id}`);
    return body;
  }
  function send(body: object, opts: { timestamp?: string; signature?: string; raw?: string } = {}) {
    const raw = opts.raw ?? JSON.stringify(body);
    const timestamp = opts.timestamp ?? String(Math.floor(Date.now() / 1000));
    const signature =
      opts.signature ??
      `sha256=${createHmac('sha256', BANK.secret).update(`${timestamp}.${raw}`).digest('hex')}`;
    return request(server())
      .post('/deposits/sepay/webhook')
      .set('Content-Type', 'application/json')
      .set('X-SePay-Timestamp', timestamp)
      .set('X-SePay-Signature', signature)
      .send(raw);
  }
  beforeAll(async () => {
    app = (
      await Test.createTestingModule({ imports: [AppModule] }).compile()
    ).createNestApplication({ rawBody: true });
    await app.init();
    db = app.get(PrismaService);
    gateway = app.get(SepayGateway);
    customer = await person(Role.CUSTOMER);
    other = await person(Role.CUSTOMER);
    admin = await person(Role.ADMIN);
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
    jest.spyOn(gateway, 'settings').mockReturnValue(BANK);
    const config = app.get(ConfigService);
    const original = config.get.bind(config);
    jest
      .spyOn(config, 'get')
      .mockImplementation((key: string) => (key === 'DEPOSIT_PROVIDER' ? 'sepay' : original(key)));
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  afterAll(async () => {
    await db.bankWebhookReceipt.deleteMany({ where: { id: { in: [...receipts] } } });
    await db.order.deleteMany({ where: { customerId: { in: users } } });
    await db.lockedProduct.deleteMany({ where: { session: { customerId: { in: users } } } });
    await db.designSession.deleteMany({ where: { customerId: { in: users } } });
    await db.session.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.product.delete({ where: { id: productId } });
    await app.close();
  });
  it('requires bank configuration and valid shipping before creating a payment', async () => {
    const id = await locked();
    for (const changes of [
      { phone: 'bad' },
      { contactName: '' },
      { deliveryAddress: '' },
      { expectedTotal: 0 },
    ])
      await begin(id, changes).expect(400);
    jest
      .spyOn(gateway, 'settings')
      .mockReturnValue({ ...BANK, qrConfigured: false, configured: false });
    await begin(id).expect(400);
    expect(await db.depositPayment.count({ where: { lockedProductId: id } })).toBe(0);
  });
  it('creates a QR without webhook credentials but cannot confirm payment or create an order', async () => {
    jest.spyOn(gateway, 'settings').mockReturnValue({ ...BANK, configured: false, secret: '' });
    const id = await locked();
    const state = (await begin(id).expect(201)).body;
    expect(state).toMatchObject({
      available: true,
      automaticConfirmation: false,
      status: 'PENDING',
      orderId: null,
    });
    expect(state.qrUrl).toContain('https://vietqr.app/img?');
    await send(transfer(state.paymentCode)).expect(403);
    const checked = (
      await request(server())
        .post(`/deposits/${id}/check`)
        .set(...auth())
        .send({ status: 'PAID' })
        .expect(200)
    ).body;
    expect(checked).toMatchObject({ status: 'PENDING', orderId: null });
    expect(await db.order.count({ where: { lockedProductId: id } })).toBe(0);
  });
  it('acknowledges signed dashboard probes without crediting a matching pending checkout', async () => {
    const id = await locked();
    const payment = (await begin(id).expect(201)).body;
    const probe = transfer(payment.paymentCode, { id: 0 });
    await send(probe, { signature: 'sha256=' + '0'.repeat(64) }).expect(403);
    for (let i = 0; i < 2; i++)
      expect((await send(probe).expect(201)).body).toEqual({ success: true });
    expect((await get(id).expect(200)).body).toMatchObject({
      status: 'PENDING',
      received: 0,
      orderId: null,
    });
    expect(await db.bankWebhookReceipt.findUnique({ where: { id: 'SEPAY:0' } })).toBeNull();
    expect(await db.order.count({ where: { lockedProductId: id } })).toBe(0);
    await send({ ...probe, id: -1 }).expect(400);
  });
  it('calculates a fixed 30% QR and persists recipient details on the server', async () => {
    const id = await locked();
    const state = (await begin(id).expect(201)).body;
    expect(state).toMatchObject({
      provider: 'SEPAY',
      total: 190000,
      deposit: 57000,
      remaining: 133000,
      status: 'PENDING',
      checkoutDetails: SHIPPING,
      orderId: null,
    });
    const url = new URL(state.qrUrl);
    expect(url.origin).toBe('https://vietqr.app');
    expect(url.searchParams.get('amount')).toBe('57000');
    expect(url.searchParams.get('des')).toBe(state.paymentCode);
    const again = (
      await begin(id, { contactName: 'Changed', deliveryAddress: 'Changed address' }).expect(201)
    ).body;
    expect(again.checkoutDetails).toEqual(SHIPPING);
    expect(again.paymentId).toBe(state.paymentId);
    expect(JSON.stringify(state)).not.toContain(BANK.secret);
    await get(id, other).expect(404);
    for (const u of [admin, workshop]) await begin(id, {}, u).expect(403);
    await begin(id, {}, other).expect(404);
    expect(await db.order.count({ where: { lockedProductId: id } })).toBe(0);
  });
  it('creates one WAITING_CONTACT order without a browser submit and notifies only customer and managers', async () => {
    const id = await locked();
    const state = (await begin(id).expect(201)).body;
    const realtime = app.get(RealtimeGateway);
    const userEvents = jest.spyOn(realtime, 'emitToUser');
    const roleEvents = jest.spyOn(realtime, 'emitToRole');
    const body = transfer(state.paymentCode);
    const responses = await Promise.all([send(body), send(body), send(body)]);
    expect(responses.map((r) => r.status)).toEqual([201, 201, 201]);
    expect(responses[0].body).toEqual({ success: true });
    const order = await db.order.findUniqueOrThrow({ where: { lockedProductId: id } });
    expect(order).toMatchObject({
      ...SHIPPING,
      status: 'WAITING_CONTACT',
      depositAmount: 57000,
      depositTransId: `SEPAY:${body.id}`,
      revision: 1,
      confirmedRevision: null,
    });
    expect(await db.order.count({ where: { lockedProductId: id } })).toBe(1);
    expect(await db.orderEvent.count({ where: { orderId: order.id, action: 'CREATED' } })).toBe(1);
    expect(userEvents.mock.calls.filter((c) => c[1] === 'order.changed')).toHaveLength(1);
    expect(roleEvents.mock.calls.filter((c) => c[1] === 'order.changed')).toEqual([
      [Role.ADMIN, 'order.changed', { orderId: order.id, status: 'WAITING_CONTACT' }],
    ]);
    const adminList = await request(server())
      .get('/orders')
      .set(...auth(admin))
      .expect(200);
    expect(adminList.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: order.id, contactName: SHIPPING.contactName }),
      ]),
    );
    await request(server())
      .get(`/orders/${order.id}`)
      .set(...auth(workshop))
      .expect(404);
    await request(server())
      .get(`/orders/${order.id}`)
      .set(...auth(other))
      .expect(404);
    expect((await get(id).expect(200)).body).toMatchObject({ status: 'PAID', orderId: order.id });
    const workshopList = await request(server())
      .get('/orders')
      .set(...auth(workshop))
      .expect(200);
    expect(workshopList.body.find((o: { id: string }) => o.id === order.id)).toBeUndefined();
  });
  it('checks HMAC against the original raw bytes and accepts formatted JSON', async () => {
    const id = await locked();
    const p = (await begin(id).expect(201)).body;
    const body = transfer(p.paymentCode);
    await send(body, { raw: JSON.stringify(body, null, 2) }).expect(201);
    expect((await get(id).expect(200)).body.status).toBe('PAID');
  });
  it.each(['forged', 'stale', 'future', 'tampered'])(
    'rejects %s webhook requests without recording a payment',
    async (kind) => {
      const id = await locked();
      const p = (await begin(id).expect(201)).body;
      const body = transfer(p.paymentCode);
      const options =
        kind === 'forged'
          ? { signature: 'sha256=' + '0'.repeat(64) }
          : kind === 'stale'
            ? { timestamp: String(Math.floor(Date.now() / 1000) - 600) }
            : kind === 'future'
              ? { timestamp: String(Math.floor(Date.now() / 1000) + 600) }
              : {
                  signature: `sha256=${createHmac('sha256', BANK.secret)
                    .update(
                      `${Math.floor(Date.now() / 1000)}.${JSON.stringify({ ...body, transferAmount: 1000 })}`,
                    )
                    .digest('hex')}`,
                };
      await send(body, options).expect(403);
      expect((await get(id).expect(200)).body.status).toBe('PENDING');
      expect(await db.order.count({ where: { lockedProductId: id } })).toBe(0);
    },
  );
  it.each([
    { transferAmount: 1000 },
    { transferAmount: 58000 },
    { transferType: 'out' },
    { accountNumber: 'OTHER' },
    { gateway: 'BIDV' },
    { code: 'UNKNOWN', content: 'No matching code' },
  ])('does not create an order for a mismatched transfer: %j', async (change) => {
    const id = await locked();
    const p = (await begin(id).expect(201)).body;
    const body = transfer(p.paymentCode, change);
    await send(body).expect(201);
    expect((await get(id).expect(200)).body.status).toBe('PENDING');
    expect(await db.order.count({ where: { lockedProductId: id } })).toBe(0);
    expect(
      await db.bankWebhookReceipt.findUnique({ where: { id: `SEPAY:${body.id}` } }),
    ).not.toBeNull();
  });
  it('keeps underpayments for review, then confirms only an exact subsequent transfer', async () => {
    const id = await locked();
    const p = (await begin(id).expect(201)).body;
    const under = transfer(p.paymentCode, { transferAmount: 1000 });
    await send(under).expect(201);
    const review = await db.bankWebhookReceipt.findUniqueOrThrow({
      where: { id: `SEPAY:${under.id}` },
    });
    expect(review).toMatchObject({
      outcome: 'REVIEW',
      reason: 'amount-mismatch',
      paymentId: p.paymentId,
    });
    const report = (
      await request(server())
        .get('/deposits/admin/list')
        .set(...auth(admin))
        .expect(200)
    ).body;
    expect(report.reviews).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: review.id, amount: 1000 })]),
    );
    for (const user of [customer, other, workshop])
      await request(server())
        .get('/deposits/admin/list')
        .set(...auth(user))
        .expect(403);
    await send(transfer(p.paymentCode)).expect(201);
    expect((await get(id).expect(200)).body.status).toBe('PAID');
  });
  it('does not reuse a transfer ID for another amount or checkout', async () => {
    const id = await locked();
    const p = (await begin(id).expect(201)).body;
    const body = transfer(p.paymentCode);
    await send(body).expect(201);
    await send({ ...body, transferAmount: 58000 }).expect(409);
    const second = await locked();
    const otherPayment = (await begin(second).expect(201)).body;
    await send({
      ...body,
      code: otherPayment.paymentCode,
      content: otherPayment.paymentCode,
    }).expect(409);
    expect((await get(second).expect(200)).body.status).toBe('PENDING');
  });
  it('retains an accidental second transfer for review without replacing the receipt or creating a second order', async () => {
    const id = await locked();
    const p = (await begin(id).expect(201)).body;
    const first = transfer(p.paymentCode);
    const extra = transfer(p.paymentCode);
    await Promise.all([send(first).expect(201), send(extra).expect(201)]);
    const rows = await db.bankWebhookReceipt.findMany({ where: { paymentId: p.paymentId } });
    expect(rows.map((r) => r.outcome).sort()).toEqual(['MATCHED', 'REVIEW']);
    expect(rows.find((r) => r.outcome === 'REVIEW')?.reason).toBe('extra-transfer');
    expect(await db.order.count({ where: { lockedProductId: id } })).toBe(1);
  });
  it('cannot confirm a deposit from a customer check or spoofed return URL', async () => {
    const id = await locked();
    await begin(id).expect(201);
    await request(server())
      .post(`/deposits/${id}/check`)
      .set(...auth())
      .send({ status: 'PAID' })
      .expect(200);
    expect(
      (
        await request(server())
          .get(`/deposits/${id}?status=PAID&resultCode=0`)
          .set(...auth())
          .expect(200)
      ).body.status,
    ).toBe('PENDING');
    expect(await db.order.count({ where: { lockedProductId: id } })).toBe(0);
  });
  it('recovers legacy paid checkouts with missing recipient details without charging again', async () => {
    const id = await locked();
    const p = (await begin(id).expect(201)).body;
    await db.depositPayment.update({
      where: { id: p.paymentId },
      data: {
        checkoutDetails: undefined,
        status: 'PAID',
        paidAt: new Date(),
        transId: `SEPAY:LEGACY-${randomUUID()}`,
      },
    });
    // Prisma's database JSON null is used only for this pre-feature legacy fixture.
    await db.$executeRaw`UPDATE "DepositPayment" SET "checkoutDetails" = NULL WHERE "id" = ${p.paymentId}`;
    expect((await get(id).expect(200)).body.needsDetails).toBe(true);
    await request(server())
      .post(`/deposits/${id}/checkout`)
      .set(...auth(other))
      .send(SHIPPING)
      .expect(404);
    const response = (
      await request(server())
        .post(`/deposits/${id}/checkout`)
        .set(...auth())
        .send(SHIPPING)
        .expect(201)
    ).body;
    expect(response).toMatchObject({ status: 'PAID', orderId: expect.any(String) });
    expect(await db.depositPayment.count({ where: { lockedProductId: id } })).toBe(1);
    await request(server())
      .post(`/deposits/${id}/checkout`)
      .set(...auth())
      .send({ ...SHIPPING, contactName: 'Changed after order' })
      .expect(201);
    expect(
      (await db.depositPayment.findUniqueOrThrow({ where: { id: p.paymentId } })).checkoutDetails,
    ).toEqual(SHIPPING);
    expect(await db.order.count({ where: { lockedProductId: id } })).toBe(1);
  });
});
