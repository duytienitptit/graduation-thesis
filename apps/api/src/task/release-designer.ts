import type { Prisma } from '../generated/prisma/client.js';

/**
 * After one of a designer's tasks ends, in the same transaction: Free again once they hold no
 * other task. Paused stays Paused. The row lock makes two endings, or an ending and a claim,
 * take turns, so the count is never out of date and nobody stays Busy with nothing to do.
 */
export async function releaseDesigner(tx: Prisma.TransactionClient, designerId: string) {
  await tx.$queryRaw`select id from "DesignerProfile" where id = ${designerId} for update`;
  const holding = await tx.task.count({ where: { designerId, status: 'ASSIGNED' } });
  if (holding) return;
  await tx.designerProfile.updateMany({
    where: { id: designerId, state: 'BUSY' },
    data: { state: 'FREE' },
  });
}
