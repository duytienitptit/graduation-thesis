import type { Prisma } from '../generated/prisma/client.js';

/**
 * Puts a new image in a view, for the customer to approve. A new front also takes back the approval
 * of the other views, because they were drawn from the front before it.
 */
export async function showInView(tx: Prisma.TransactionClient, viewId: string, versionId: string) {
  const view = await tx.productView.update({
    where: { id: viewId },
    data: { versionId, status: 'READY' },
  });
  if (view.type !== 'FRONT') return;
  await tx.productView.updateMany({
    where: { sessionId: view.sessionId, id: { not: view.id }, status: 'APPROVED' },
    data: { status: 'READY' },
  });
}
