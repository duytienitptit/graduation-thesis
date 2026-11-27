import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { audit } from '../common/audit.js';
import { Clock } from '../common/clock.js';
import { pageArgs } from '../common/paging.js';
import type { SpecSnapshot } from '../design/design-session.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { TaskStatus } from '../generated/prisma/enums.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TaskDispatchService } from './task-dispatch.service.js';
import { TaskNoticeSender } from './task-notice-sender.js';
import { lockSession, TasksService } from './tasks.service.js';

const LIST_INCLUDE = {
  customer: { select: { id: true, name: true } },
  designer: { include: { user: { select: { id: true, name: true } } } },
  session: { select: { specSnapshot: true } },
  targetView: { select: { type: true } },
} as const;

type ListedTask = Prisma.TaskGetPayload<{ include: typeof LIST_INCLUDE }>;

/** The admin's task tools (design sections 7.5 and 8): see, return to the queue, cancel. */
@Injectable()
export class TasksAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: TasksService,
    private readonly dispatcher: TaskDispatchService,
    private readonly sender: TaskNoticeSender,
    private readonly clock: Clock,
  ) {}

  /**
   * Newest first. `slow` keeps the tasks the checks flagged: nobody took it within 2 working
   * hours, or the designer went silent for 24 hours.
   */
  async list(filter: { status?: TaskStatus; slow?: boolean }, page: number) {
    const slow: Prisma.TaskWhereInput = {
      OR: [
        { status: 'WAITING', noTakerNoticeAt: { not: null } },
        { status: 'ASSIGNED', silenceAlertAt: { not: null } },
      ],
    };
    const tasks = await this.prisma.task.findMany({
      where: { ...(filter.status ? { status: filter.status } : {}), ...(filter.slow ? slow : {}) },
      orderBy: { createdAt: 'desc' },
      ...pageArgs(page),
      include: LIST_INCLUDE,
    });
    return tasks.map(view);
  }

  /**
   * A taken task goes back to the queue (owner's choice, 2026-11-27): the same task, without
   * its designer, who goes Free. Chat and old samples stay for the next designer; the "Agree",
   * the final and the back content go, and the 2-hour and 48-hour clocks start again.
   */
  async requeue(admin: AuthUser, taskId: string, reason: string) {
    const now = this.clock.now();
    const task = await this.prisma.$transaction(async (tx) => {
      const current = await this.findOpen(tx, taskId);
      const { count } = await tx.task.updateMany({
        where: { id: taskId, status: 'ASSIGNED' },
        data: {
          status: 'WAITING',
          designerId: null,
          assignedAt: null,
          agreedVersionId: null,
          agreedAt: null,
          finalVersionId: null,
          backDescription: null,
          backFileId: null,
          silenceAlertAt: null,
          noTakerNoticeAt: null,
          lastChatNoticeAt: null,
          queuedAt: now,
        },
      });
      if (!count) throw new ConflictException({ code: 'not-assigned' });

      // Paused stays Paused; Busy was holding this task.
      await tx.designerProfile.updateMany({
        where: { id: current.designerId!, state: 'BUSY' },
        data: { state: 'FREE' },
      });
      // Old Telegram messages were already marked taken; new ones go out from today.
      await tx.taskNotice.deleteMany({ where: { taskId } });
      await tx.taskMessage.create({
        data: {
          taskId,
          senderId: admin.id,
          kind: 'TEXT',
          text:
            `Quản trị đã trả yêu cầu về hàng chờ để tìm designer khác. Lý do: ${reason}`,
          createdAt: now,
        },
      });
      await audit(tx, admin.id, 'TASK_REQUEUED', taskId, {
        reason,
        designerId: current.designerId,
      });
      return current;
    });

    // Both the customer and the designer who lost the task reload it.
    this.tasks.announce(task);
    await this.dispatcher.dispatch();
    return this.get(taskId);
  }

  /** Like the customer's cancel, at any time and with a reason the customer sees. */
  async cancel(admin: AuthUser, taskId: string, reason: string) {
    const now = this.clock.now();
    const task = await this.prisma.$transaction(async (tx) => {
      const current = await this.findOpen(tx, taskId);
      const { count } = await tx.task.updateMany({
        where: { id: taskId, status: current.status },
        data: { status: 'CANCELLED', cancelledAt: now, cancelReason: reason },
      });
      if (!count) throw new ConflictException({ code: 'not-open' });
      if (current.designerId) {
        await tx.designerProfile.updateMany({
          where: { id: current.designerId, state: 'BUSY' },
          data: { state: 'FREE' },
        });
      }
      await this.tasks.reopenSession(tx, current);
      await audit(tx, admin.id, 'TASK_CANCELLED', taskId, {
        reason,
        designerId: current.designerId,
      });
      return current;
    });

    const notices = await this.prisma.taskNotice.findMany({
      where: { taskId },
      select: { id: true },
    });
    await this.sender.markTaken(task, notices, 'cancelled');
    this.tasks.announce(task);
    if (task.designerId) await this.dispatcher.dispatch();
    return this.get(taskId);
  }

  private async get(taskId: string) {
    return view(
      await this.prisma.task.findUniqueOrThrow({ where: { id: taskId }, include: LIST_INCLUDE }),
    );
  }

  /** The task, locked with its session, as long as it is waiting or taken. */
  private async findOpen(tx: Prisma.TransactionClient, taskId: string) {
    const found = await tx.task.findUnique({ where: { id: taskId } });
    if (!found) throw new NotFoundException();
    await lockSession(tx, found.sessionId);
    const current = await tx.task.findUniqueOrThrow({
      where: { id: taskId },
      include: { designer: true },
    });
    if (current.status !== 'WAITING' && current.status !== 'ASSIGNED') {
      throw new ConflictException({ code: 'not-open' });
    }
    return current;
  }
}

function view(task: ListedTask) {
  const specs = task.session.specSnapshot as unknown as Partial<SpecSnapshot>;
  return {
    id: task.id,
    status: task.status,
    requirement: task.requirement,
    productName: specs.product?.name ?? null,
    targetView: task.targetView?.type ?? null,
    customer: task.customer,
    designer: task.designer && { userId: task.designer.user.id, name: task.designer.user.name },
    createdAt: task.createdAt,
    queuedAt: task.queuedAt,
    assignedAt: task.assignedAt,
    // The checks' signals; `slow` is either of them.
    noTakerNoticeAt: task.noTakerNoticeAt,
    silenceAlertAt: task.silenceAlertAt,
    slow:
      (task.status === 'WAITING' && !!task.noTakerNoticeAt) ||
      (task.status === 'ASSIGNED' && !!task.silenceAlertAt),
    doneAt: task.doneAt,
    closedAt: task.closedAt,
    closeReason: task.closeReason,
    cancelledAt: task.cancelledAt,
    cancelReason: task.cancelReason,
  };
}
