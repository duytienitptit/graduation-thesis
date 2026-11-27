import { Injectable, NotFoundException } from '@nestjs/common';
import { audit } from '../common/audit.js';
import { pageArgs } from '../common/paging.js';
import { Role, TicketStatus } from '../generated/prisma/enums.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';

export const TICKET_EVENT = 'ticket.changed';

/** Support and complaints: any user writes, an admin answers. */
@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  /** Admins see every ticket with who sent it; everyone else sees their own. Newest first. */
  list(user: AuthUser, page: number) {
    const admin = user.role === Role.ADMIN;
    const sender = { select: { id: true, name: true, email: true, role: true } };
    return this.prisma.ticket.findMany({
      where: admin ? {} : { userId: user.id },
      orderBy: { createdAt: 'desc' },
      ...pageArgs(page),
      ...(admin ? { include: { user: sender } } : {}),
    });
  }

  async create(user: AuthUser, subject: string, body: string) {
    const ticket = await this.prisma.ticket.create({ data: { userId: user.id, subject, body } });
    const event = { ticketId: ticket.id, status: ticket.status };
    this.realtime.emitToRole(Role.ADMIN, TICKET_EVENT, event);
    return ticket;
  }

  async answer(admin: AuthUser, id: string, status: TicketStatus, response: string) {
    const ticket = await this.prisma.$transaction(async (tx) => {
      if (!(await tx.ticket.findUnique({ where: { id } }))) throw new NotFoundException();
      const updated = await tx.ticket.update({ where: { id }, data: { status, response } });
      await audit(tx, admin.id, 'TICKET_ANSWERED', id, { status, response });
      return updated;
    });
    this.realtime.emitToUser(ticket.userId, TICKET_EVENT, { ticketId: id, status });
    return ticket;
  }
}
