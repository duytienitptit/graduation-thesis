import type { Prisma } from '../generated/prisma/client.js';

export type AuditAction =
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'PASSWORD_RESET'
  | 'PRODUCT_CREATED'
  | 'PRODUCT_UPDATED'
  | 'TICKET_ANSWERED'
  | 'DESIGNER_STATE'
  | 'TASK_REQUEUED'
  | 'TASK_CANCELLED'
  | 'TEMPLATE_CREATED'
  | 'TEMPLATE_UPDATED';

/** Records an admin's change in the same transaction as the change, so neither exists alone. */
export function audit(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: AuditAction,
  entityId: string,
  data?: object,
) {
  return tx.auditLog.create({
    data: { actorId, action, entityId, data: data as Prisma.InputJsonObject | undefined },
  });
}
