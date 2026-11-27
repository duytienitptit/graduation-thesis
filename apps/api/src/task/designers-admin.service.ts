import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { audit } from '../common/audit.js';
import { Role } from '../generated/prisma/enums.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TaskDispatchService } from './task-dispatch.service.js';

const DESIGNER_FIELDS = {
  user: { select: { id: true, name: true, email: true, active: true } },
  tasks: {
    where: { status: 'ASSIGNED' as const },
    select: { id: true, requirement: true, assignedAt: true, silenceAlertAt: true },
  },
};

/** The admin's view of designers (design section 8): who can take work, and pausing them. */
@Injectable()
export class DesignersAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: TaskDispatchService,
  ) {}

  async list() {
    const profiles = await this.prisma.designerProfile.findMany({
      where: { user: { role: Role.DESIGNER } },
      include: DESIGNER_FIELDS,
      orderBy: { user: { name: 'asc' } },
    });
    const finished = await this.prisma.task.groupBy({
      by: ['designerId', 'status'],
      where: {
        designerId: { in: profiles.map((profile) => profile.id) },
        status: { in: ['DONE', 'CLOSED'] },
      },
      _count: { _all: true },
    });
    const count = (designerId: string, status: string) =>
      finished.find((row) => row.designerId === designerId && row.status === status)?._count
        ._all ?? 0;

    return profiles.map((profile) => ({
      ...view(profile),
      doneCount: count(profile.id, 'DONE'),
      closedCount: count(profile.id, 'CLOSED'),
    }));
  }

  /** Free and Paused only; a designer keeps a held task until it is done, closed or returned. */
  async setState(admin: AuthUser, userId: string, state: 'FREE' | 'PAUSED') {
    const profile = await this.prisma.$transaction(async (tx) => {
      const current = await tx.designerProfile.findUnique({
        where: { userId },
        include: { user: true },
      });
      if (!current || current.user.role !== Role.DESIGNER) throw new NotFoundException();
      if (state === 'FREE' && !current.user.active) {
        throw new ConflictException({ code: 'account-off' });
      }
      // The held tasks themselves, then the state: old data can disagree with Busy.
      const holding = await tx.task.count({
        where: { designerId: current.id, status: 'ASSIGNED' },
      });
      if (holding) throw new ConflictException({ code: 'designer-has-task' });
      const { count } = await tx.designerProfile.updateMany({
        where: { id: current.id, state: { not: 'BUSY' } },
        data: { state },
      });
      if (!count) throw new ConflictException({ code: 'designer-has-task' });
      await audit(tx, admin.id, 'DESIGNER_STATE', userId, { from: current.state, to: state });
      return tx.designerProfile.findUniqueOrThrow({
        where: { id: current.id },
        include: DESIGNER_FIELDS,
      });
    });
    // A designer back at work hears about waiting tasks now, not at the next check.
    if (state === 'FREE') await this.dispatcher.dispatch();
    return view(profile);
  }
}

type ProfileWithFields = {
  id: string;
  state: string;
  telegramChatId: string | null;
  telegramUsername: string | null;
  user: { id: string; name: string; email: string; active: boolean };
  tasks: {
    id: string;
    requirement: string;
    assignedAt: Date | null;
    silenceAlertAt: Date | null;
  }[];
};

function view(profile: ProfileWithFields) {
  return {
    userId: profile.user.id,
    name: profile.user.name,
    email: profile.user.email,
    active: profile.user.active,
    state: profile.state,
    telegramLinked: !!profile.telegramChatId,
    telegramUsername: profile.telegramUsername,
    // Normally at most one; more means old data that broke the one-task rule.
    currentTasks: profile.tasks,
  };
}
