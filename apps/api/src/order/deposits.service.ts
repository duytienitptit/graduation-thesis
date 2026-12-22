import { createHash, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { CatalogPort } from '../integrations/catalog/catalog.port.js';
import type { SpecSnapshot } from '../design/design-session.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { DepositPayment } from '../generated/prisma/client.js';
import { Role } from '../generated/prisma/enums.js';
import { pageArgs } from '../common/paging.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { CheckoutDetailsDto, StartDepositDto } from './checkout-details.dto.js';
import { depositBreakdown } from '@shirt-design/shared';
import { MomoGateway, MomoResult } from './momo.gateway.js';
import { SepayGateway } from './sepay.gateway.js';
import { SepayWebhookDto } from './sepay-webhook.dto.js';
import { DiscountsService } from './discounts.service.js';
import { orderFromDeposit } from './order-from-deposit.js';
import { OrderEmailService } from './order-email.service.js';
import { orderSnapshot, OrderSnapshot } from './order-snapshot.js';

const PENDING_CODES = [1000, 7000, 7002, 9000];
type OrderResult = Awaited<ReturnType<typeof orderFromDeposit>>;
const details = (body: CheckoutDetailsDto): Prisma.InputJsonObject => ({
  contactName: body.contactName,
  phone: body.phone,
  deliveryAddress: body.deliveryAddress,
  note: body.note ?? '',
});

@Injectable()
export class DepositsService {
  constructor(
    private readonly db: PrismaService,
    private readonly catalog: CatalogPort,
    private readonly momo: MomoGateway,
    private readonly realtime: RealtimeGateway,
    private readonly sepay: SepayGateway,
    private readonly config: ConfigService,
    private readonly discounts: DiscountsService,
    private readonly emails: OrderEmailService,
  ) {}

  private provider() {
    return this.config.get<string>('DEPOSIT_PROVIDER')?.toUpperCase() === 'SEPAY'
      ? 'SEPAY'
      : 'MOMO';
  }
  private settings(provider: string) {
    return provider === 'SEPAY' ? this.sepay.settings() : this.momo.settings();
  }

  async adminList(page: number) {
    const [payments, total, reviews] = await this.db.$transaction([
      this.db.depositPayment.findMany({
        ...pageArgs(page),
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        include: {
          customer: { select: { name: true, email: true } },
          lockedProduct: { include: { order: { select: { id: true, code: true } } } },
        },
      }),
      this.db.depositPayment.count(),
      this.db.bankWebhookReceipt.findMany({
        where: { outcome: 'REVIEW' },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);
    return {
      automaticConfirmation: this.settings(this.provider()).configured,
      items: payments.map((p) => ({
        id: p.id,
        lockedProductId: p.lockedProductId,
        provider: p.provider,
        paymentCode: p.paymentCode,
        status: p.status,
        amount: p.amount,
        total: p.total,
        environment: p.environment,
        transId: p.transId,
        paidAt: p.paidAt,
        createdAt: p.createdAt,
        customer: p.customer,
        orderId: p.lockedProduct.order?.id ?? null,
        orderCode: p.lockedProduct.order?.code ?? null,
      })),
      total,
      page,
      pageSize: 50,
      reviews: reviews.map((r) => ({
        id: r.id,
        reason: r.reason,
        paymentId: r.paymentId,
        createdAt: r.createdAt,
        amount: (r.payload as Record<string, unknown>).transferAmount,
        content: (r.payload as Record<string, unknown>).content,
      })),
    };
  }

  private async own(user: AuthUser, id: string) {
    const locked = await this.db.lockedProduct.findUnique({
      where: { id },
      include: { session: true, order: true },
    });
    if (!locked || locked.session.customerId !== user.id) throw new NotFoundException();
    return locked;
  }

  async status(user: AuthUser, id: string) {
    const locked = await this.own(user, id);
    const payments = await this.db.depositPayment.findMany({
      where: { lockedProductId: id, customerId: user.id, status: { not: 'CANCELLED' } },
      orderBy: { createdAt: 'desc' },
    });
    const paid = payments.filter((p) => p.status === 'PAID');
    const current = paid[0] ?? payments.find((p) => p.status !== 'FAILED') ?? payments[0];
    let snapshot = current
      ? (current.snapshot as unknown as OrderSnapshot)
      : orderSnapshot(
          locked.session.specSnapshot as unknown as SpecSnapshot,
          await this.catalog.getProduct(
            (locked.session.specSnapshot as unknown as SpecSnapshot).product.id,
          ),
        );
    let couponIssue: string | null = null;
    if (!current) {
      try {
        snapshot = await this.discounts.price(this.db, id, user.id, snapshot);
      } catch (e) {
        if (e instanceof ConflictException)
          couponIssue = (e.getResponse() as { code: string }).code;
        else throw e;
      }
    }
    const selected = locked.discountCodeId
      ? await this.db.discountCode.findUnique({
          where: { id: locked.discountCodeId },
          select: { code: true },
        })
      : null;
    const amounts =
      snapshot.quote && Number.isSafeInteger(snapshot.quote.total) && snapshot.quote.total > 0
        ? depositBreakdown(snapshot.quote.total)
        : null;
    const provider = current?.provider ?? this.provider();
    const settings = this.settings(provider);
    return {
      ...amounts,
      coupon: snapshot.coupon ?? null,
      couponCode: snapshot.coupon?.code ?? selected?.code ?? null,
      couponIssue,
      canChangeCoupon: payments.length === 0 && !locked.order,
      canCancelQr: payments.length === 1 && this.isOpenQr(payments[0]) && !locked.order,
      percent: 30,
      provider,
      available: provider === 'SEPAY' ? this.sepay.settings().qrConfigured : settings.configured,
      automaticConfirmation: settings.configured,
      environment: current?.environment ?? settings.environment,
      status: paid.length ? 'PAID' : (current?.status ?? 'UNPAID'),
      payUrl: !paid.length && current?.status === 'PENDING' ? current.payUrl : null,
      qrUrl: !paid.length && current?.status === 'PENDING' ? current.qrUrl : null,
      paymentCode: current?.paymentCode ?? null,
      bankDetails: current?.bankDetails ?? null,
      checkoutDetails: current?.checkoutDetails ?? null,
      paymentId: current?.id ?? null,
      paidAt: paid[0]?.paidAt ?? null,
      received: paid.reduce((total, p) => total + p.amount, 0),
      orderId: locked.order?.id ?? null,
      needsDetails: !!paid.length && !locked.order,
      canPay: !couponIssue && !!amounts && amounts.deposit >= 1000 && amounts.deposit <= 50000000,
    };
  }

  async begin(user: AuthUser, id: string, body: StartDepositDto) {
    const requestedProvider = this.provider();
    const locked = await this.own(user, id);
    if (locked.order) throw new ConflictException({ code: 'order-exists' });
    const settings = this.settings(requestedProvider);
    const available =
      requestedProvider === 'SEPAY' ? this.sepay.settings().qrConfigured : settings.configured;
    if (!available) throw new BadRequestException({ code: 'deposit-not-configured' });
    const spec = locked.session.specSnapshot as unknown as SpecSnapshot;
    const baseSnapshot = orderSnapshot(spec, await this.catalog.getProduct(spec.product.id));
    const payment = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "LockedProduct" WHERE "id" = ${id} FOR UPDATE`;
      if (await tx.order.findUnique({ where: { lockedProductId: id } }))
        throw new ConflictException({ code: 'order-exists' });
      const existing = await tx.depositPayment.findFirst({
        where: { lockedProductId: id, status: { in: ['CREATING', 'PENDING', 'PAID'] } },
        orderBy: { createdAt: 'asc' },
      });
      if (existing) return existing;
      const previous = await tx.depositPayment.findFirst({
        where: { lockedProductId: id, status: { not: 'CANCELLED' } },
        orderBy: { createdAt: 'asc' },
      });
      const snapshot = previous
        ? (previous.snapshot as unknown as OrderSnapshot)
        : await this.discounts.price(tx, id, user.id, baseSnapshot, true);
      if (
        !snapshot.quote ||
        !Number.isSafeInteger(snapshot.quote.total) ||
        snapshot.quote.total <= 0
      )
        throw new ConflictException({ code: 'deposit-no-price' });
      if (snapshot.quote.total !== body.expectedTotal)
        throw new ConflictException({ code: 'deposit-price-changed' });
      const amounts = depositBreakdown(snapshot.quote.total);
      if (amounts.deposit < 1000 || amounts.deposit > 50000000)
        throw new BadRequestException({ code: 'deposit-out-of-range' });
      const bank = this.sepay.settings();
      const paymentCode =
        requestedProvider === 'SEPAY'
          ? `FAX${randomUUID().replaceAll('-', '').toUpperCase()}`
          : null;
      return tx.depositPayment.create({
        data: {
          lockedProductId: id,
          customerId: user.id,
          provider: requestedProvider,
          checkoutDetails: details(body),
          amount: amounts.deposit,
          total: amounts.total,
          snapshot: snapshot as unknown as Prisma.InputJsonObject,
          partnerCode:
            requestedProvider === 'SEPAY' ? bank.accountNumber : this.momo.settings().partnerCode,
          environment: settings.environment,
          ...(paymentCode
            ? {
                status: 'PENDING',
                paymentCode,
                qrUrl: this.sepay.qr(bank, amounts.deposit, paymentCode),
                bankDetails: {
                  bankCode: bank.bankCode,
                  bankGateway: bank.bankGateway,
                  accountNumber: bank.accountNumber,
                  accountName: bank.accountName,
                },
              }
            : {}),
        },
      });
    });
    if (payment.total !== body.expectedTotal)
      throw new ConflictException({ code: 'deposit-price-changed' });
    // An existing attempt keeps its original provider, quote and recipient, including after a retry.
    if (payment.provider === 'MOMO' && payment.status === 'CREATING') {
      const momo = this.momo.settings();
      if (
        !momo.configured ||
        payment.partnerCode !== momo.partnerCode ||
        payment.environment !== momo.environment
      )
        throw new ConflictException({ code: 'momo-configuration-changed' });
      const response = await this.momo.create(payment.id, payment.amount, locked.sessionId);
      await this.db.depositPayment.updateMany({
        where: { id: payment.id, status: 'CREATING' },
        data: { status: 'PENDING', payUrl: response.payUrl },
      });
    }
    return this.status(user, id);
  }

  async selectCoupon(user: AuthUser, id: string, code: string | null) {
    const locked = await this.own(user, id);
    const specs = locked.session.specSnapshot as unknown as SpecSnapshot;
    const base = orderSnapshot(specs, await this.catalog.getProduct(specs.product.id));
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "LockedProduct" WHERE "id" = ${id} FOR UPDATE`;
      if (
        (await tx.depositPayment.count({
          where: { lockedProductId: id, status: { not: 'CANCELLED' } },
        })) ||
        (await tx.order.findUnique({ where: { lockedProductId: id } }))
      )
        throw new ConflictException({ code: 'coupon-checkout-locked' });
      if (code) await this.discounts.select(tx, id, user.id, base, code);
      else await tx.lockedProduct.update({ where: { id }, data: { discountCodeId: null } });
    });
    this.notify(user.id, id, null);
    return this.status(user, id);
  }

  /** A MoMo request can still be paid on MoMo's side, so only a bank QR can be dropped. */
  private isOpenQr(payment: DepositPayment) {
    return payment.provider === 'SEPAY' && payment.status === 'PENDING';
  }

  /** Drops the unpaid QR and its discount, so the customer starts again from the original price. */
  async cancelQr(user: AuthUser, id: string, paymentId: string) {
    await this.own(user, id);
    await this.db.$transaction(async (tx) => {
      // The same lock as the bank webhook: a transfer is credited before the cancel, or not at all.
      await tx.$queryRaw`SELECT "id" FROM "LockedProduct" WHERE "id" = ${id} FOR UPDATE`;
      const payments = await tx.depositPayment.findMany({ where: { lockedProductId: id } });
      const payment = payments.find((p) => p.id === paymentId);
      if (!payment) throw new NotFoundException();
      if (payment.status === 'CANCELLED') return;
      const open = payments.filter((p) => p.status !== 'CANCELLED');
      if (open.length !== 1 || !this.isOpenQr(payment))
        throw new ConflictException({ code: 'deposit-not-cancellable' });
      await tx.depositPayment.update({ where: { id: paymentId }, data: { status: 'CANCELLED' } });
      await tx.discountReservation.deleteMany({
        where: { lockedProductId: id, redeemedAt: null },
      });
      // Back to the original price; the customer enters a code again if they want one.
      await tx.lockedProduct.update({ where: { id }, data: { discountCodeId: null } });
    });
    this.notify(user.id, id, null);
    return this.status(user, id);
  }

  async completeCheckout(user: AuthUser, id: string, body: CheckoutDetailsDto) {
    await this.own(user, id);
    const result = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "LockedProduct" WHERE "id" = ${id} FOR UPDATE`;
      const existing = await tx.order.findUnique({ where: { lockedProductId: id } });
      if (existing) return { order: existing, created: false };
      const paid = await tx.depositPayment.findFirst({
        where: { lockedProductId: id, customerId: user.id, status: 'PAID' },
        orderBy: { paidAt: 'asc' },
      });
      if (!paid) throw new ConflictException({ code: 'deposit-required' });
      const payment = await tx.depositPayment.update({
        where: { id: paid.id },
        data: { checkoutDetails: details(body) },
      });
      return orderFromDeposit(tx, payment);
    });
    this.notify(user.id, id, result);
    return this.status(user, id);
  }

  async ipn(body: MomoResult) {
    if (!this.momo.verifyIpn(body))
      throw new ForbiddenException({ code: 'momo-invalid-signature' });
    const payment = await this.db.depositPayment.findUnique({ where: { id: body.orderId } });
    if (!payment) throw new NotFoundException();
    if (
      payment.provider !== 'MOMO' ||
      body.requestId !== payment.id ||
      body.orderInfo !== `FaxTech - Coc 30% ${payment.id}` ||
      body.extraData !== '' ||
      body.orderType !== 'momo_wallet'
    )
      throw new BadRequestException({ code: 'momo-response-mismatch' });
    await this.apply(payment, body);
  }

  private async apply(payment: DepositPayment, result: MomoResult) {
    if (
      result.partnerCode !== payment.partnerCode ||
      result.orderId !== payment.id ||
      result.amount !== payment.amount ||
      !Number.isInteger(result.resultCode)
    )
      throw new BadRequestException({ code: 'momo-response-mismatch' });
    const success = result.resultCode === 0;
    if (success && (!Number.isSafeInteger(Number(result.transId)) || Number(result.transId) <= 0))
      throw new BadRequestException({ code: 'momo-invalid-transaction' });
    const order = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "LockedProduct" WHERE "id" = ${payment.lockedProductId} FOR UPDATE`;
      const current = await tx.depositPayment.findUniqueOrThrow({ where: { id: payment.id } });
      if (current.status === 'PAID') {
        if (success && current.transId !== String(result.transId))
          throw new ConflictException({ code: 'momo-transaction-mismatch' });
        return orderFromDeposit(tx, current);
      }
      const updated = await tx.depositPayment.update({
        where: { id: payment.id },
        data: {
          status: success
            ? 'PAID'
            : PENDING_CODES.includes(result.resultCode)
              ? current.status === 'CREATING'
                ? 'CREATING'
                : 'PENDING'
              : 'FAILED',
          resultCode: result.resultCode,
          ...(success ? { transId: String(result.transId), paidAt: new Date() } : {}),
        },
      });
      if (success)
        await tx.discountReservation.updateMany({
          where: { lockedProductId: payment.lockedProductId, redeemedAt: null },
          data: { redeemedAt: updated.paidAt },
        });
      return success ? orderFromDeposit(tx, updated) : null;
    });
    this.notify(payment.customerId, payment.lockedProductId, order);
  }

  async bankWebhook(
    body: SepayWebhookDto,
    raw: Buffer | undefined,
    signature?: string,
    timestamp?: string,
  ) {
    if (!this.sepay.verify(raw, signature, timestamp))
      throw new ForbiddenException({ code: 'sepay-invalid-signature' });
    // SePay Dashboard's signed connection probe has id=0. A probe never records money or creates an order.
    if (body.id === 0) return;
    const account = this.sepay.settings();
    // Fingerprint stable business fields, independent of JSON formatting or delivery timestamp.
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify([
          body.id,
          body.gateway,
          body.accountNumber,
          body.subAccount ?? '',
          body.code ?? '',
          body.content,
          body.transferType,
          body.transferAmount,
          body.referenceCode ?? '',
        ]),
      )
      .digest('hex');
    const receiptId = `SEPAY:${body.id}`;
    const codes = [
      ...new Set([
        ...(body.content.toUpperCase().match(/\bFAX[A-F0-9]{32}\b/g) ?? []),
        ...(body.code ? [body.code.toUpperCase()] : []),
      ]),
    ];
    const code = codes.length === 1 ? codes[0] : null;
    const payment = code
      ? await this.db.depositPayment.findUnique({ where: { paymentCode: code } })
      : null;
    const result = await this.db.$transaction(async (tx) => {
      // Serialize provider transaction IDs as well as checkout IDs, including unmatched receipts.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${receiptId}, 0))::text`;
      const existing = await tx.bankWebhookReceipt.findUnique({ where: { id: receiptId } });
      if (existing) {
        if (existing.fingerprint !== fingerprint)
          throw new ConflictException({ code: 'sepay-transaction-mismatch' });
        return null;
      }
      let reason: string | null = null;
      if (body.transferType !== 'in') reason = 'outgoing';
      else if (
        body.accountNumber !== account.accountNumber ||
        body.gateway.toLowerCase() !== account.bankGateway.toLowerCase()
      )
        reason = 'wrong-account';
      else if (!payment || payment.provider !== 'SEPAY') reason = 'unknown-payment-code';
      let order: OrderResult = null;
      if (!reason && payment) {
        await tx.$queryRaw`SELECT "id" FROM "LockedProduct" WHERE "id" = ${payment.lockedProductId} FOR UPDATE`;
        const current = await tx.depositPayment.findUniqueOrThrow({ where: { id: payment.id } });
        const bank = current.bankDetails as { accountNumber?: string; bankGateway?: string } | null;
        if (
          current.environment !== account.environment ||
          bank?.accountNumber !== body.accountNumber ||
          bank?.bankGateway?.toLowerCase() !== body.gateway.toLowerCase()
        )
          reason = 'wrong-account';
        // Its discount use was given back, so the old price no longer holds: a manager decides.
        else if (current.status === 'CANCELLED') reason = 'cancelled-qr';
        else if (body.transferAmount !== current.amount) reason = 'amount-mismatch';
        else if (current.status === 'PAID') reason = 'extra-transfer';
        else {
          const paid = await tx.depositPayment.update({
            where: { id: current.id },
            data: { status: 'PAID', transId: receiptId, paidAt: new Date(), resultCode: 0 },
          });
          await tx.discountReservation.updateMany({
            where: { lockedProductId: payment.lockedProductId, redeemedAt: null },
            data: { redeemedAt: paid.paidAt },
          });
          order = await orderFromDeposit(tx, paid);
          if (!order) reason = 'missing-checkout-details';
        }
      }
      await tx.bankWebhookReceipt.create({
        data: {
          id: receiptId,
          fingerprint,
          payload: JSON.parse(raw!.toString()) as Prisma.InputJsonObject,
          paymentId: payment?.id ?? null,
          outcome:
            reason === 'outgoing' || reason === 'wrong-account'
              ? 'IGNORED'
              : reason
                ? 'REVIEW'
                : 'MATCHED',
          reason,
        },
      });
      return order;
    });
    if (payment) this.notify(payment.customerId, payment.lockedProductId, result);
    else this.realtime.emitToRole(Role.ADMIN, 'deposit.changed', {});
  }

  private notify(customerId: string, lockedProductId: string, result: OrderResult) {
    this.realtime.emitToUser(customerId, 'deposit.changed', { lockedProductId });
    this.realtime.emitToRole(Role.ADMIN, 'deposit.changed', { lockedProductId });
    if (result?.created) {
      const event = { orderId: result.order.id, status: result.order.status };
      this.realtime.emitToUser(customerId, 'order.changed', event);
      this.realtime.emitToRole(Role.ADMIN, 'order.changed', event);
      this.emails.sendCheck(result.order.id);
    }
  }
}
