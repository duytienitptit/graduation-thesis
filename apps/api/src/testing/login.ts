import { INestApplication } from '@nestjs/common';
import { SessionAuthService } from '../integrations/auth/session-auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export { UNUSABLE_PASSWORD as NO_PASSWORD } from '../integrations/auth/password.js';

/**
 * A session for an existing account, as login would give, without its password:
 * test accounts have none. The login route itself is tested in auth.spec.ts.
 */
export async function loginAs(app: INestApplication, email: string) {
  const user = await app.get(PrismaService).user.findUniqueOrThrow({
    where: { email },
    select: { id: true, email: true, name: true, role: true },
  });
  return { token: await app.get(SessionAuthService).createSession(user.id), user };
}
