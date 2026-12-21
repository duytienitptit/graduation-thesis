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
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '../generated/prisma/enums.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';
import { waitFor } from '../testing/wait-for.js';
import { MailPort } from '../integrations/mail/mail.port.js';
import { ConfigService } from '@nestjs/config';
import { MomoGateway } from './momo.gateway.js';

const SHIPPING = {
  phone: '0000000000',
  contactName: 'Khách kiểm thử',
  deliveryAddress: 'Địa chỉ kiểm thử, không giao hàng thật',
};
const SETTINGS = {
  partnerCode: 'JEST_MOMO',
  accessKey: 'contract-test-access',
  secretKey: 'contract-test-secret',
  ipnUrl: 'https://callback.example.test/deposits/momo/ipn',
  origin: 'http://localhost:3000',
  environment: 'sandbox',
  configured: true,
};
const sign = (data: Record<string, unknown>, fields: readonly string[]) =>
  createHmac('sha256', SETTINGS.secretKey)
    .update(fields.map((k) => `${k}=${data[k] ?? ''}`).join('&'))
    .digest('hex');
const IPN = [
  'accessKey',
  'amount',
  'extraData',
  'message',
  'orderId',
  'orderInfo',
  'orderType',
  'partnerCode',
  'payType',
  'requestId',
  'responseTime',
  'resultCode',
  'transId',
];
const CREATED = [
  'accessKey',
  'amount',
  'message',
  'orderId',
  'partnerCode',
  'payUrl',
  'requestId',
  'responseTime',
  'resultCode',
];

describe('MoMo deposit gate (provider calls mocked, no real payments)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let gateway: MomoGateway;
  let customer: { id: string; token: string };
  let other: { id: string; token: string };
  let admin: { id: string; token: string };
  let workshop: { id: string; token: string };
  const userIds: string[] = [];
  const productId = `momo-${randomUUID()}`;
  const server = () => app.getHttpServer();
  const auth = (user = customer) => ['Authorization', `Bearer ${user.token}`] as const;
  const get = (id: string, user = customer) =>
    request(server())
      .get(`/deposits/${id}`)
      .set(...auth(user));
  const begin = (id: string, user = customer) =>
    request(server())
      .post(`/deposits/${id}/start`)
      .set(...auth(user))
      .send({ expectedTotal: 190000, ...SHIPPING });
  const order = (id: string, user = customer) =>
    request(server())
      .post('/orders')
      .set(...auth(user))
      .send({
        lockedProductId: id,
        phone: '0000000000',
        contactName: 'Khách kiểm thử',
        deliveryAddress: 'Địa chỉ kiểm thử, không giao hàng thật',
      });

  async function person(role: Role) {
    const email = `${randomUUID()}@momo.test`;
    const user = await db.user.create({
      data: { email, name: `Test ${role}`, role, passwordHash: NO_PASSWORD },
    });
    userIds.push(user.id);
    return { id: user.id, token: (await loginAs(app, email)).token };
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
  function callback(id: string, changes: Record<string, unknown> = {}) {
    const body = {
      partnerCode: SETTINGS.partnerCode,
      orderId: id,
      requestId: id,
      amount: 57000,
      resultCode: 0,
      transId: randomInt(1, 2 ** 48),
      message: 'Successful.',
      extraData: '',
      orderInfo: `FaxTech - Coc 30% ${id}`,
      orderType: 'momo_wallet',
      payType: 'qr',
      responseTime: Date.now(),
      ...changes,
    };
    return { ...body, signature: sign({ ...body, accessKey: SETTINGS.accessKey }, IPN) };
  }
  const ipn = (body: object) => request(server()).post('/deposits/momo/ipn').send(body);
  function fakeFetch() {
    return jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      const response = {
        partnerCode: SETTINGS.partnerCode,
        orderId: body.orderId,
        requestId: body.requestId,
        amount: body.amount,
        message: 'Successful.',
        responseTime: Date.now(),
        resultCode: 0,
        payUrl: 'https://test-payment.momo.vn/v2/gateway/pay?t=contract-test',
      };
      return new Response(
        JSON.stringify({
          ...response,
          signature: sign({ ...response, accessKey: SETTINGS.accessKey }, CREATED),
        }),
        { status: 200 },
      );
    });
  }
  beforeAll(async () => {
    app = (
      await Test.createTestingModule({ imports: [AppModule] }).compile()
    ).createNestApplication();
    await app.init();
    db = app.get(PrismaService);
    gateway = app.get(MomoGateway);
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
    jest.spyOn(gateway, 'settings').mockReturnValue(SETTINGS);
    const config = app.get(ConfigService);
    const original = config.get.bind(config);
    jest
      .spyOn(config, 'get')
      .mockImplementation((key: string) => (key === 'DEPOSIT_PROVIDER' ? 'momo' : original(key)));
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  afterAll(async () => {
    await db.order.deleteMany({ where: { customerId: { in: userIds } } });
    await db.lockedProduct.deleteMany({ where: { session: { customerId: { in: userIds } } } });
    await db.designSession.deleteMany({ where: { customerId: { in: userIds } } });
    await db.session.deleteMany({ where: { userId: { in: userIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.product.delete({ where: { id: productId } });
    await app.close();
  });

  it('calculates 30% on the server, hides keys and restricts access', async () => {
    const id = await locked();
    const res = await get(id).expect(200);
    expect(res.body).toMatchObject({
      total: 190000,
      deposit: 57000,
      remaining: 133000,
      percent: 30,
      status: 'UNPAID',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/contract-test-access|contract-test-secret/);
    await get(id, other).expect(404);
    for (const user of [admin, workshop]) {
      await get(id, user).expect(403);
      await begin(id, user).expect(403);
    }
    await request(server()).get(`/deposits/${id}`).expect(401);
    await begin(id, other).expect(404);
    expect((await order(id).expect(409)).body.code).toBe('deposit-required');
  });
  it('never bypasses the gate when MoMo is not configured', async () => {
    jest.spyOn(gateway, 'settings').mockReturnValue({ ...SETTINGS, configured: false });
    const id = await locked();
    expect((await get(id).expect(200)).body.available).toBe(false);
    await begin(id).expect(400);
    expect(await db.depositPayment.count({ where: { lockedProductId: id } })).toBe(0);
    await order(id).expect(409);
  });
  it('signs the create request and reuses a pending payment', async () => {
    const fetch = fakeFetch();
    const id = await locked();
    await request(server())
      .post(`/deposits/${id}/start`)
      .set(...auth())
      .send({ expectedTotal: 1000, ...SHIPPING })
      .expect(409);
    const first = (await begin(id).expect(201)).body;
    const again = (await begin(id).expect(201)).body;
    expect(first.paymentId).toBe(again.paymentId);
    expect(fetch).toHaveBeenCalledTimes(1);
    const sent = JSON.parse(String(fetch.mock.calls[0][1]?.body));
    expect(sent).toMatchObject({ amount: 57000, autoCapture: true, requestType: 'captureWallet' });
    expect(sent.signature).toBe(
      sign({ ...sent, accessKey: SETTINGS.accessKey }, [
        'accessKey',
        'amount',
        'extraData',
        'ipnUrl',
        'orderId',
        'orderInfo',
        'partnerCode',
        'redirectUrl',
        'requestId',
        'requestType',
      ]),
    );
    await request(server())
      .get(`/deposits/${id}?resultCode=0&status=PAID`)
      .set(...auth())
      .expect(200);
    await order(id).expect(409);
  });
  it('handles concurrent begins as one merchant payment reference', async () => {
    fakeFetch();
    const id = await locked();
    const responses = await Promise.all([begin(id), begin(id)]);
    expect(responses.map((r) => r.status)).toEqual([201, 201]);
    expect(new Set(responses.map((r) => r.body.paymentId)).size).toBe(1);
    expect(await db.depositPayment.count({ where: { lockedProductId: id } })).toBe(1);
  });
  it('preserves an uncertain create for an idempotent retry', async () => {
    const failed = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network timeout'));
    const id = await locked();
    await begin(id).expect(502);
    const before = await db.depositPayment.findFirstOrThrow({ where: { lockedProductId: id } });
    expect(before.status).toBe('CREATING');
    failed.mockRestore();
    fakeFetch();
    const after = (await begin(id).expect(201)).body;
    expect(after.paymentId).toBe(before.id);
  });
  it('rejects forged callbacks and mismatched fields', async () => {
    fakeFetch();
    const id = await locked();
    const payment = (await begin(id).expect(201)).body.paymentId;
    await ipn({ ...callback(payment), signature: '0'.repeat(64) }).expect(403);
    for (const change of [
      { amount: 1000 },
      { requestId: randomUUID() },
      { orderInfo: 'changed' },
      { extraData: 'changed' },
      { orderType: 'changed' },
      { transId: 0 },
    ])
      await ipn(callback(payment, change)).expect(400);
    await ipn(callback(payment, { partnerCode: 'WRONG' })).expect(403);
    await ipn(callback(randomUUID())).expect(404);
    expect((await get(id).expect(200)).body.status).toBe('PENDING');
    await order(id).expect(409);
  });
  it('requires a final successful result and makes duplicate IPNs idempotent', async () => {
    fakeFetch();
    const mail = jest.spyOn(app.get(MailPort), 'send').mockResolvedValue();
    const id = await locked();
    const payment = (await begin(id).expect(201)).body.paymentId;
    await ipn(callback(payment, { resultCode: 9000 })).expect(204);
    expect((await get(id).expect(200)).body.status).toBe('PENDING');
    await order(id).expect(409);
    const success = callback(payment);
    const responses = await Promise.all([ipn(success), ipn(success)]);
    expect(responses.map((r) => r.status)).toEqual([204, 204]);
    const paid = await db.depositPayment.findUniqueOrThrow({ where: { id: payment } });
    await ipn(callback(payment, { transId: success.transId + 1 })).expect(409);
    await ipn(callback(payment, { resultCode: 1006 })).expect(204);
    const after = await db.depositPayment.findUniqueOrThrow({ where: { id: payment } });
    expect(after.paidAt).toEqual(paid.paidAt);
    expect(after.status).toBe('PAID');
    const automatic = await db.order.findUniqueOrThrow({ where: { lockedProductId: id } });
    const created = (
      await request(server())
        .get(`/orders/${automatic.id}`)
        .set(...auth())
        .expect(200)
    ).body;
    expect(created).toMatchObject({
      ...SHIPPING,
      status: 'WAITING_CONTACT',
      depositAmount: 57000,
      balanceDue: 133000,
      depositTransId: String(success.transId),
    });
    expect(await db.order.count({ where: { lockedProductId: id } })).toBe(1);
    expect(await db.orderEvent.count({ where: { orderId: created.id, action: 'CREATED' } })).toBe(
      1,
    );
    // One order check by email, however many IPNs arrive; the customer has a day to answer.
    expect(created.customerCheck).toBe('WAITING');
    await waitFor(() => mail.mock.calls.length > 0);
    expect(mail).toHaveBeenCalledTimes(1);
    expect(mail.mock.calls[0][0].subject).toBe(`Xác nhận đơn ${automatic.code} — FaxTech`);
    await order(id).expect(409);
    await begin(id).expect(409);
  });
  it('allows a retry only after a verified failure', async () => {
    fakeFetch();
    const id = await locked();
    const first = (await begin(id).expect(201)).body.paymentId;
    await ipn(callback(first, { resultCode: 1006 })).expect(204);
    expect((await get(id).expect(200)).body.status).toBe('FAILED');
    const next = (await begin(id).expect(201)).body.paymentId;
    expect(next).not.toBe(first);
  });
  it('checks MoMo server-to-server if the IPN was missed', async () => {
    const fetch = fakeFetch();
    const id = await locked();
    const payment = (await begin(id).expect(201)).body.paymentId;
    fetch.mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      expect(body.signature).toBe(
        sign({ ...body, accessKey: SETTINGS.accessKey }, [
          'accessKey',
          'orderId',
          'partnerCode',
          'requestId',
        ]),
      );
      return new Response(JSON.stringify({ ...callback(payment), requestId: body.requestId }), {
        status: 200,
      });
    });
    await request(server())
      .post(`/deposits/${id}/check`)
      .set(...auth(other))
      .send({})
      .expect(404);
    const checked = (
      await request(server())
        .post(`/deposits/${id}/check`)
        .set(...auth())
        .send({})
        .expect(200)
    ).body;
    expect(checked).toMatchObject({ status: 'PAID', orderId: expect.any(String) });
  });
  it('lets only managers reconcile payments and their automatically created orders', async () => {
    fakeFetch();
    const id = await locked();
    const payment = (await begin(id).expect(201)).body.paymentId;
    await ipn(callback(payment)).expect(204);
    for (const user of [customer, other, workshop])
      await request(server())
        .get('/deposits/admin/list')
        .set(...auth(user))
        .expect(403);
    const result = (
      await request(server())
        .get('/deposits/admin/list')
        .set(...auth(admin))
        .expect(200)
    ).body;
    expect(result.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: payment,
          status: 'PAID',
          amount: 57000,
          orderId: expect.any(String),
        }),
      ]),
    );
    expect(JSON.stringify(result)).not.toMatch(/contract-test-secret|contract-test-access|payUrl/);
  });
  it.each(['invalid-signature', 'untrusted-url', 'wrong-amount'])(
    'rejects a signed-create contract violation: %s',
    async (variant) => {
      jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
        const sent = JSON.parse(String(init?.body));
        const response = {
          partnerCode: SETTINGS.partnerCode,
          orderId: sent.orderId,
          requestId: sent.requestId,
          amount: variant === 'wrong-amount' ? 1000 : 57000,
          message: 'Successful.',
          responseTime: Date.now(),
          resultCode: 0,
          payUrl:
            variant === 'untrusted-url'
              ? 'https://attacker.example/pay'
              : 'https://test-payment.momo.vn/v2/gateway/pay?t=test',
        };
        const signature =
          variant === 'invalid-signature'
            ? '0'.repeat(64)
            : sign({ ...response, accessKey: SETTINGS.accessKey }, CREATED);
        return new Response(JSON.stringify({ ...response, signature }), { status: 200 });
      });
      const id = await locked();
      await begin(id).expect(502);
      await order(id).expect(409);
    },
  );

  it('keeps the paid quote when catalog prices later change', async () => {
    fakeFetch();
    const id = await locked();
    const payment = (await begin(id).expect(201)).body.paymentId;
    await ipn(callback(payment)).expect(204);
    try {
      await db.product.update({ where: { id: productId }, data: { basePrice: 120000 } });
      const automatic = await db.order.findUniqueOrThrow({ where: { lockedProductId: id } });
      const created = (
        await request(server())
          .get(`/orders/${automatic.id}`)
          .set(...auth())
          .expect(200)
      ).body;
      expect(created.snapshot.quote.total).toBe(190000);
      const bad = await request(server())
        .post(`/orders/${created.id}/actions`)
        .set(...auth(admin))
        .send({ action: 'ADJUST', revision: 1, note: 'Không đổi giá sau cọc', quantity: 3 })
        .expect(409);
      expect(bad.body.code).toBe('deposit-price-locked');
    } finally {
      await db.product.update({ where: { id: productId }, data: { basePrice: 95000 } });
    }
  });
  it('rejects an invalid signature in the create response', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          partnerCode: SETTINGS.partnerCode,
          orderId: 'wrong',
          requestId: 'wrong',
          amount: 57000,
          resultCode: 0,
          payUrl: 'https://attacker.example/',
        }),
        { status: 200 },
      ),
    );
    const id = await locked();
    await begin(id).expect(502);
    await order(id).expect(409);
  });
});
