import type { DepositPayment, Prisma } from '../generated/prisma/client.js';
import { isPhone } from './order.dto.js';
import type { OrderSnapshot } from './order-snapshot.js';
import { CONFIRM_WINDOW_MS, depositBreakdown } from '@shirt-design/shared';

/** Called under the locked-product row lock, in the same transaction as payment confirmation. */
export async function orderFromDeposit(tx: Prisma.TransactionClient, payment: DepositPayment) {
  const existing = await tx.order.findUnique({
    where: { lockedProductId: payment.lockedProductId },
  });
  if (existing) return { order: existing, created: false };
  const details = payment.checkoutDetails as {
    contactName?: string;
    phone?: string;
    deliveryAddress?: string;
    note?: string;
  } | null;
  const snapshot = payment.snapshot as unknown as OrderSnapshot;
  // Legacy payment attempts may predate server-side checkout details. Keep their receipt for recovery.
  if (
    payment.status !== 'PAID' ||
    !payment.paidAt ||
    !payment.transId ||
    !details ||
    typeof details.contactName !== 'string' ||
    details.contactName.trim().length < 2 ||
    !isPhone(details.phone) ||
    typeof details.deliveryAddress !== 'string' ||
    details.deliveryAddress.trim().length < 5 ||
    !snapshot.quote ||
    payment.total !== snapshot.quote.total ||
    depositBreakdown(payment.total).deposit !== payment.amount
  )
    return null;
  const order = await tx.order.create({
    data: {
      lockedProductId: payment.lockedProductId,
      customerId: payment.customerId,
      contactName: details.contactName,
      phone: details.phone!,
      deliveryAddress: details.deliveryAddress,
      note: details.note ?? '',
      snapshot: payment.snapshot as Prisma.InputJsonObject,
      originalSnapshot: payment.snapshot as Prisma.InputJsonObject,
      depositId: payment.id,
      depositAmount: payment.amount,
      depositPaidAt: payment.paidAt,
      depositTransId: payment.transId,
      // The customer has a day to check the order themself before the manager phones.
      confirmDueAt: new Date(Date.now() + CONFIRM_WINDOW_MS),
      events: {
        create: {
          actorId: payment.customerId,
          action: 'CREATED',
          note: 'Hệ thống tự tạo đơn sau khi xác minh đủ cọc 30%.',
          data: {
            automaticallyCreated: true,
            paymentId: payment.id,
            depositAmount: payment.amount,
          },
        },
      },
    },
  });
  return { order, created: true };
}
