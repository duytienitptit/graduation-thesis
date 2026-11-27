import { ConflictException, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client.js';
import { Role } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuthPort, AuthUser } from './auth.port.js';
import { hashPassword, UNUSABLE_PASSWORD, verifyPassword } from './password.js';
import { SESSION_MAX_AGE_MS } from './session-token.js';

const USER_FIELDS = { id: true, email: true, name: true, role: true } as const;

const digest = (token: string) => createHash('sha256').update(token).digest('hex');

/** Person 1's login: email and password, with sessions kept in the database. */
@Injectable()
export class SessionAuthService extends AuthPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async verifyToken(token: string): Promise<AuthUser | null> {
    const session = await this.prisma.session.findUnique({
      where: { hash: digest(token) },
      include: { user: { select: { ...USER_FIELDS, active: true } } },
    });
    if (!session || session.expiresAt <= new Date() || !session.user.active) return null;
    const { active: _, ...user } = session.user;
    return user;
  }

  /** Returns the raw token; only its hash is stored. */
  async createSession(userId: string) {
    const token = randomBytes(32).toString('hex');
    const now = new Date();
    await this.prisma.session.create({
      data: {
        hash: digest(token),
        userId,
        expiresAt: new Date(now.getTime() + SESSION_MAX_AGE_MS),
      },
    });
    // Expired logins are cleared here, so they need no scheduler.
    await this.prisma.session.deleteMany({ where: { expiresAt: { lte: now } } });
    return token;
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    const valid = await verifyPassword(password, user?.passwordHash ?? UNUSABLE_PASSWORD);
    if (!user || !user.active || !valid) return null;
    const { id, name, role } = user;
    return { token: await this.createSession(id), user: { id, email: user.email, name, role } };
  }

  /** Anyone may sign up, always as a customer; other roles come from an admin. */
  async register(name: string, email: string, password: string) {
    const passwordHash = await hashPassword(password);
    let user: AuthUser;
    try {
      user = await this.prisma.user.create({
        data: { name, email, passwordHash, role: Role.CUSTOMER },
        select: USER_FIELDS,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({ code: 'email-taken' });
      }
      throw error;
    }
    return { token: await this.createSession(user.id), user };
  }

  async logout(token: string) {
    await this.prisma.session.deleteMany({ where: { hash: digest(token) } });
  }

  /** Ends every login of the account, this one too, so a stolen session stops working. */
  async changePassword(userId: string, current: string, next: string) {
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verifyPassword(current, passwordHash))) return false;
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await hashPassword(next) },
      }),
      this.prisma.session.deleteMany({ where: { userId } }),
    ]);
    return true;
  }
}
