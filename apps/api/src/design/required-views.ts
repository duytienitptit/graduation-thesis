import type { Prisma } from '../generated/prisma/client.js';
import type { SpecSnapshot } from './design-session.service.js';

/** The pictures a customer must approve. An extra view is never required. */
const REQUIRED_VIEWS = ['FRONT', 'BACK', 'CLOSE_UP'] as const;

/** A printed shirt has a print on the front only, so it has no picture of the back. */
export const hasBack = (session: { specSnapshot: unknown }) =>
  (session.specSnapshot as SpecSnapshot).product.shirtType !== 'PRINTED';

/** The pictures made from the front. */
export const generatedViews = (session: { specSnapshot: unknown }) =>
  hasBack(session) ? (['BACK', 'CLOSE_UP'] as const) : (['CLOSE_UP'] as const);

/**
 * Whether the customer approved every required picture. A session's pictures are created together,
 * so the ones it has are the ones it needs: a printed shirt from before 2026-12-22 still has a back.
 */
export async function allViewsApproved(db: Prisma.TransactionClient, sessionId: string) {
  const views = await db.productView.findMany({
    where: { sessionId, type: { in: [...REQUIRED_VIEWS] } },
    select: { status: true },
  });
  return views.length > 0 && views.every((view) => view.status === 'APPROVED');
}
