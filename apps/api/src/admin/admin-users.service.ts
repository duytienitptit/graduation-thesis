import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { audit } from '../common/audit.js';
import { pageArgs } from '../common/paging.js';
import { Prisma } from '../generated/prisma/client.js';
import type { DesignerProfile, User } from '../generated/prisma/client.js';
import { Role } from '../generated/prisma/enums.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { hashPassword } from '../integrations/auth/password.js';
import { setPassword } from '../integrations/auth/set-password.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { CreateUserDto, UpdateUserDto } from './admin.dto.js';

type UserWithDesigner = User & { designer: DesignerProfile | null };

/** Person 1's account management, with this part's designer rules. */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async list(page: number, search?: string) {
    const part = { contains: search, mode: 'insensitive' } as const;
    const users = await this.prisma.user.findMany({
      where: search ? { OR: [{ name: part }, { email: part }] } : {},
      orderBy: { createdAt: 'desc' },
      ...pageArgs(page),
      include: { designer: true },
    });
    return users.map(view);
  }

  async create(admin: AuthUser, body: CreateUserDto) {
    const passwordHash = await hashPassword(body.password);
    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            name: body.name,
            email: body.email,
            role: body.role,
            passwordHash,
            ...(body.role === Role.DESIGNER ? { designer: { create: {} } } : {}),
          },
          include: { designer: true },
        });
        await audit(tx, admin.id, 'USER_CREATED', created.id, {
          name: body.name,
          email: body.email,
          role: body.role,
        });
        return created;
      });
      return view(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({ code: 'email-taken' });
      }
      throw error;
    }
  }

  /** Every change logs the account out, so its new role or lock applies at once. */
  async update(admin: AuthUser, id: string, body: UpdateUserDto) {
    const user = await this.prisma.$transaction(async (tx) => {
      // One account change at a time, so two admins cannot remove the last admin together.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('admin-accounts'))`;
      const current = await tx.user.findUnique({ where: { id }, include: { designer: true } });
      if (!current) throw new NotFoundException();

      const leavesDesign =
        current.role === Role.DESIGNER && (body.role !== Role.DESIGNER || !body.active);
      if (leavesDesign && current.designer) {
        const holding = await tx.task.count({
          where: { designerId: current.designer.id, status: 'ASSIGNED' },
        });
        if (holding) throw new ConflictException({ code: 'designer-has-task' });
        // Busy means holding a task; the claim checks the state too, so this cannot race it.
        const { count } = await tx.designerProfile.updateMany({
          where: { id: current.designer.id, state: { not: 'BUSY' } },
          data: { state: 'PAUSED' },
        });
        if (!count) throw new ConflictException({ code: 'designer-has-task' });
      }

      const leavesAdmin =
        current.role === Role.ADMIN && current.active && (body.role !== Role.ADMIN || !body.active);
      if (leavesAdmin) {
        const admins = await tx.user.count({ where: { role: Role.ADMIN, active: true } });
        if (admins <= 1) throw new ConflictException({ code: 'last-admin' });
      }

      if (body.role === Role.DESIGNER) {
        await tx.designerProfile.upsert({
          where: { userId: id },
          update: {},
          create: { userId: id },
        });
      }

      const updated = await tx.user.update({
        where: { id },
        data: { name: body.name, role: body.role, active: body.active },
        include: { designer: true },
      });
      await tx.session.deleteMany({ where: { userId: id } });
      await audit(tx, admin.id, 'USER_UPDATED', id, { ...body });
      return updated;
    });
    this.realtime.disconnectUser(id);
    return view(user);
  }

  /** Their own password is changed on the account page, which asks for the current one. */
  async resetPassword(admin: AuthUser, id: string, password: string) {
    if (id === admin.id) throw new ConflictException({ code: 'own-password' });
    const passwordHash = await hashPassword(password);
    const user = await this.prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({ where: { id }, include: { designer: true } });
      if (!current) throw new NotFoundException();
      await setPassword(tx, id, passwordHash);
      await audit(tx, admin.id, 'PASSWORD_RESET', id, { name: current.name, email: current.email });
      return current;
    });
    this.realtime.disconnectUser(id);
    return view(user);
  }
}

function view(user: UserWithDesigner) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
    designer: user.designer && {
      state: user.designer.state,
    },
  };
}
