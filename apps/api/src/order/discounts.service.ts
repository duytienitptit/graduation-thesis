import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { DiscountCode } from '../generated/prisma/client.js';
import { pageArgs } from '../common/paging.js';
import type { AuthUser } from '../integrations/auth/auth.port.js';
import type { OrderSnapshot } from './order-snapshot.js';
import { CreateDiscountDto } from './discount.dto.js';
import { DEPOSIT_PERCENT, depositBreakdown } from '@shirt-design/shared';

/** The payment providers refuse less than this, in VND. */
const MIN_DEPOSIT = 1000;
/** The smallest order total whose deposit, rounded up, reaches MIN_DEPOSIT. */
const MIN_TOTAL = Math.floor(((MIN_DEPOSIT - 1) * 100) / DEPOSIT_PERCENT) + 1;

@Injectable()
export class DiscountsService {
  constructor(private readonly db: PrismaService) {}
  async list(page: number) {
    return this.db.$transaction(
      async (tx) => {
        const [items, total] = await Promise.all([
          tx.discountCode.findMany({
            ...pageArgs(page),
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            include: { _count: { select: { reservations: true } } },
          }),
          tx.discountCode.count(),
        ]);
        const redeemed = await tx.discountReservation.groupBy({
          by: ['discountCodeId'],
          where: {
            discountCodeId: { in: items.map((item) => item.id) },
            redeemedAt: { not: null },
          },
          _count: { _all: true },
        });
        const counts = new Map(redeemed.map((row) => [row.discountCodeId, row._count._all]));
        return {
          items: items.map(({ _count, ...item }) => ({
            ...item,
            reservedUses: _count.reservations,
            redeemedUses: counts.get(item.id) ?? 0,
          })),
          total,
          page,
          pageSize: 50,
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async create(user: AuthUser, body: CreateDiscountDto) {
    if (body.kind === 'PERCENT' && body.value > 99)
      throw new BadRequestException({ code: 'coupon-percent-range' });
    if (body.expiresAt && new Date(body.expiresAt) <= new Date())
      throw new BadRequestException({ code: 'coupon-expiry' });
    try {
      return await this.db.discountCode.create({
        data: {
          code: body.code,
          kind: body.kind,
          value: body.value,
          maxUses: body.maxUses,
          minimumTotal: body.minimumTotal ?? 0,
          expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
          note: body.note ?? '',
          createdById: user.id,
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException({ code: 'coupon-code-taken' });
      throw e;
    }
  }
  async setActive(id: string, active: boolean) {
    try {
      return await this.db.discountCode.update({ where: { id }, data: { active } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025')
        throw new NotFoundException();
      throw e;
    }
  }
  async select(
    tx: Prisma.TransactionClient,
    lockedId: string,
    customerId: string,
    base: OrderSnapshot,
    code: string,
  ) {
    const coupon = await tx.discountCode.findUnique({ where: { code } });
    if (!coupon) throw new ConflictException({ code: 'coupon-invalid' });
    await this.check(tx, coupon, lockedId, customerId, base);
    await tx.lockedProduct.update({ where: { id: lockedId }, data: { discountCodeId: coupon.id } });
  }
  async price(
    tx: Prisma.TransactionClient,
    lockedId: string,
    customerId: string,
    base: OrderSnapshot,
    reserve = false,
  ): Promise<OrderSnapshot> {
    const locked = await tx.lockedProduct.findUniqueOrThrow({ where: { id: lockedId } });
    if (!locked.discountCodeId) return base;
    if (reserve)
      await tx.$queryRaw`SELECT "id" FROM "DiscountCode" WHERE "id" = ${locked.discountCodeId} FOR UPDATE`;
    const coupon = await tx.discountCode.findUniqueOrThrow({
      where: { id: locked.discountCodeId },
    });
    const priced = await this.check(tx, coupon, lockedId, customerId, base);
    if (reserve)
      await tx.discountReservation.create({
        data: { discountCodeId: coupon.id, lockedProductId: lockedId, customerId },
      });
    return priced;
  }
  private async check(
    tx: Prisma.TransactionClient,
    coupon: DiscountCode,
    lockedId: string,
    customerId: string,
    base: OrderSnapshot,
  ) {
    if (!coupon.active || (coupon.expiresAt && coupon.expiresAt <= new Date()))
      throw new ConflictException({ code: 'coupon-invalid' });
    // No unique index backs the one-use rule: `price` locks the code's row before it reserves.
    const reservations = await tx.discountReservation.findMany({
      where: { discountCodeId: coupon.id, customerId },
      select: { lockedProductId: true },
    });
    const own = reservations.some((r) => r.lockedProductId === lockedId);
    if (!coupon.reusable && !own && reservations.length)
      throw new ConflictException({ code: 'coupon-used' });
    const count = await tx.discountReservation.count({ where: { discountCodeId: coupon.id } });
    if (!own && count >= coupon.maxUses) throw new ConflictException({ code: 'coupon-exhausted' });
    if (
      !base.quote ||
      !Number.isSafeInteger(base.quote.total) ||
      base.quote.total < coupon.minimumTotal
    )
      throw new ConflictException({ code: 'coupon-minimum' });
    const subtotal = base.quote.total;
    const amount =
      coupon.kind === 'PERCENT'
        ? // A small order gets the largest reduction that still leaves a payable deposit.
          Math.min(
            Number((BigInt(subtotal) * BigInt(coupon.value)) / 100n),
            Math.max(0, subtotal - MIN_TOTAL),
          )
        : coupon.value;
    const total = subtotal - amount;
    if (total <= 0 || depositBreakdown(total).deposit < MIN_DEPOSIT)
      throw new ConflictException({ code: 'coupon-too-large' });
    return {
      ...base,
      quote: { ...base.quote, total },
      coupon: {
        id: coupon.id,
        code: coupon.code,
        kind: coupon.kind,
        value: coupon.value,
        subtotal,
        discountAmount: amount,
      },
    };
  }
}
