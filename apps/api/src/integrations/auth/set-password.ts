import type { Prisma } from '../../generated/prisma/client.js';

/**
 * Stores a new password and ends what the old one could still open: every login of the account,
 * and every reset link sent for it. Close its Socket.IO connections after the transaction.
 */
export async function setPassword(
  tx: Prisma.TransactionClient,
  userId: string,
  passwordHash: string,
) {
  await tx.user.update({ where: { id: userId }, data: { passwordHash } });
  await tx.session.deleteMany({ where: { userId } });
  await tx.passwordReset.deleteMany({ where: { userId } });
}
