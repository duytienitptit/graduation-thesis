import { randomInt } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CatalogPort } from '../integrations/catalog/catalog.port.js';
import type { SpecSnapshot } from '../design/design-session.service.js';
import { orderSnapshot } from '../order/order-snapshot.js';
import { depositBreakdown } from '@shirt-design/shared';

/** Test fixture only. Real customers can only obtain PAID through verified MoMo results. */
export async function recordTestDeposit(app: INestApplication, lockedProductId: string) {
  if (process.env.NODE_ENV !== 'test') throw new Error('Test fixture used outside tests');
  const db = app.get(PrismaService);
  const locked = await db.lockedProduct.findUniqueOrThrow({
    where: { id: lockedProductId },
    include: { session: true },
  });
  const specs = locked.session.specSnapshot as unknown as SpecSnapshot;
  const snapshot = orderSnapshot(specs, await app.get(CatalogPort).getProduct(specs.product.id));
  if (!snapshot.quote || snapshot.quote.total <= 0) return;
  const amounts = depositBreakdown(snapshot.quote.total);
  return db.depositPayment.create({
    data: {
      lockedProductId,
      customerId: locked.session.customerId,
      status: 'PAID',
      amount: amounts.deposit,
      total: amounts.total,
      snapshot: snapshot as never,
      partnerCode: 'JEST_ONLY',
      environment: 'sandbox',
      paidAt: new Date(),
      transId: String(randomInt(1, 2 ** 48)),
    },
  });
}
