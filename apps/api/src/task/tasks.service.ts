import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Clock } from '../common/clock.js';
import { isWorkingHours } from '../common/vietnam-time.js';
import { withBackAnswers } from '../design/back-answers.js';
import { goOnFrom, rememberBack } from '../design/show-in-view.js';
import type { Prisma } from '../generated/prisma/client.js';
import { Role, type TaskStatus } from '../generated/prisma/enums.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { releaseDesigner } from './release-designer.js';
import { TaskAccessService } from './task-access.service.js';

export const TASK_EVENT = 'design.task';
/** Sent to every designer when the waiting list may have changed; the page reloads it. */
export const TASK_QUEUE_EVENT = 'design.queue';
export const OPEN_TASK_STATUSES = ['WAITING', 'ASSIGNED'] as const;

/** Only one change at a time per session, so a view task and locking cannot cross. */
export const lockSession = (tx: Prisma.TransactionClient, sessionId: string) =>
  tx.$queryRaw`select pg_advisory_xact_lock(hashtext(${`session:${sessionId}`}::text))::text`;

type SummaryTask = Prisma.TaskGetPayload<{
  include: { designer: { include: { user: { select: { name: true } } } } };
}>;

export type ClaimResult =
  { ok: true; taskId: string } | { ok: false; reason: 'already-taken' | 'designer-paused' };

export interface TaskRequest {
  requirement: string;
  expectedVersionId?: string | null;
  /** An earlier image of the view to start from. */
  versionId?: string;
  /** Raw answers to the back questions. */
  back?: Record<string, unknown>;
}

// Pin the attachment to its version, never to a mutable view or an expiring download URL.
function openingMessage(
  senderId: string,
  requirement: string,
  versionId: string | null,
  createdAt: Date,
) {
  return {
    create: { senderId, kind: 'TEXT' as const, text: requirement.trim(), versionId, createdAt },
  };
}

class ClaimRefused extends Error {
  constructor(readonly reason: 'already-taken' | 'designer-paused') {
    super(reason);
  }
}

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly access: TaskAccessService,
    private readonly clock: Clock,
  ) {}

  /**
   * Moves the session to the designer branch, which ends AI editing while it waits. The task
   * carries an AI image, or none while the design has none: the AI failed, or was never asked.
   */
  async create(
    customer: AuthUser,
    sessionId: string,
    versionId: string | undefined,
    { requirement, back }: TaskRequest,
  ) {
    const session = await this.prisma.designSession.findUnique({ where: { id: sessionId } });
    if (!session || session.hiddenAt) throw new NotFoundException();
    if (session.customerId !== customer.id) throw new ForbiddenException();

    if (versionId) {
      const version = await this.prisma.designVersion.findFirst({
        where: { id: versionId, sessionId, source: 'AI' },
      });
      if (!version) throw new NotFoundException('This design has no such AI image');
    } else if (await this.prisma.designVersion.count({ where: { sessionId, source: 'AI' } })) {
      throw new ConflictException({ code: 'image-needed' });
    }

    const now = this.clock.now();
    const task = await this.prisma.$transaction(async (tx) => {
      const active = await tx.aiJob.count({
        where: { sessionId, status: { in: ['QUEUED', 'RUNNING'] } },
      });
      if (active) throw new ConflictException('An image is still being created');

      const { count } = await tx.designSession.updateMany({
        where: { id: sessionId, status: 'ANSWERED' },
        data: {
          status: 'DESIGNER',
          // The designer makes the back, so the customer says here what it prints.
          ...(back ? { answers: withBackAnswers(session, back) as Prisma.InputJsonObject } : {}),
        },
      });
      if (!count) throw new ConflictException('A task cannot be created now');

      return tx.task.create({
        data: {
          sessionId,
          customerId: customer.id,
          requirement: requirement.trim(),
          referenceVersionId: versionId ?? null,
          messages: openingMessage(customer.id, requirement, versionId ?? null, now),
          createdAt: now,
          queuedAt: now,
        },
      });
    });

    this.queueChanged();
    return task;
  }

  /**
   * Asks a designer for one view the AI did not get right. The front is sent along; it can be the
   * target only while it waits for approval, which a custom kit's front does.
   */
  async createForView(
    customer: AuthUser,
    sessionId: string,
    viewId: string,
    { requirement, back, expectedVersionId, versionId }: TaskRequest,
  ) {
    const session = await this.prisma.designSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new NotFoundException();
    if (session.customerId !== customer.id) throw new ForbiddenException();

    const now = this.clock.now();
    const task = await this.prisma.$transaction(async (tx) => {
      await lockSession(tx, sessionId);
      const current = await tx.designSession.findUniqueOrThrow({ where: { id: sessionId } });
      if (current.status !== 'VIEWS') throw new ConflictException('Views cannot be changed now');

      const view = await tx.productView.findFirst({ where: { id: viewId, sessionId } });
      if (!view) throw new NotFoundException('View not found');
      if (expectedVersionId !== undefined && view.versionId !== expectedVersionId) {
        throw new ConflictException({ code: 'view-changed' });
      }
      if (view.type === 'FRONT' && view.status === 'APPROVED') {
        throw new ConflictException({ code: 'front-view' });
      }
      if (view.status === 'APPROVED') throw new ConflictException({ code: 'view-approved' });

      const busy = await tx.aiJob.count({
        where: { viewId, status: { in: ['QUEUED', 'RUNNING'] } },
      });
      if (busy) throw new ConflictException('An image for this view is being created');
      const open = await tx.task.count({
        where: { targetViewId: viewId, status: { in: [...OPEN_TASK_STATUSES] } },
      });
      if (open) throw new ConflictException({ code: 'view-with-designer' });
      if (versionId) await goOnFrom(tx, view, versionId);

      const front = await tx.productView.findFirstOrThrow({
        where: { sessionId, type: 'FRONT' },
        include: { version: { select: { source: true } } },
      });
      if (back) {
        if (view.type !== 'BACK') throw new BadRequestException('Only the back has back answers');
        // A designer's front came with the designer's own back content, which counts instead,
        // unless the designer was asked for the front alone.
        const frontOnly = await tx.task.count({
          where: { targetViewId: front.id, finalVersionId: front.versionId },
        });
        if (front.version?.source === 'DESIGNER' && !frontOnly) {
          throw new ConflictException({ code: 'designer-back' });
        }
        if (!versionId) await rememberBack(tx, view);
        await tx.designSession.update({
          where: { id: sessionId },
          data: { answers: withBackAnswers(current, back) as Prisma.InputJsonObject },
        });
      }
      return tx.task.create({
        data: {
          sessionId,
          customerId: customer.id,
          requirement: requirement.trim(),
          referenceVersionId: front.versionId!,
          // Keep the front for design lineage, but show the requested angle in chat.
          messages: openingMessage(
            customer.id,
            requirement,
            versionId ?? view.versionId ?? front.versionId,
            now,
          ),
          targetViewId: viewId,
          createdAt: now,
          queuedAt: now,
        },
      });
    });

    this.queueChanged();
    return task;
  }

  /** Never cancel a request that changed state while the confirmation dialog was open. */
  async removeFromInbox(customer: AuthUser, taskId: string, expected: TaskStatus) {
    if (expected === 'WAITING') return this.cancel(customer, taskId, { hideFromInbox: true });
    const task = await this.access.openAs(customer, taskId, 'CUSTOMER');
    const { count } = await this.prisma.task.updateMany({
      where: { id: taskId, customerId: customer.id, status: expected },
      data: { customerInboxHiddenAt: this.clock.now() },
    });
    if (!count) throw new ConflictException({ code: 'task-changed' });
    this.realtime.emitToUser(customer.id, TASK_EVENT, { sessionId: task.sessionId, taskId });
  }

  /** Any time while nobody has taken it; once taken, cancelling belongs to an admin. */
  async cancel(customer: AuthUser, taskId: string, { hideFromInbox = false } = {}) {
    const task = await this.access.openAs(customer, taskId, 'CUSTOMER');
    const now = this.clock.now();

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.task.updateMany({
        where: { id: taskId, status: 'WAITING' },
        data: {
          status: 'CANCELLED',
          cancelledAt: now,
          ...(hideFromInbox ? { customerInboxHiddenAt: now } : {}),
        },
      });
      if (!count) throw new ConflictException({ code: 'not-waiting' });
      await this.reopenSession(tx, task);
    });

    this.announce(task);
  }

  /** The designer ends a task early, usually because the customer went silent. */
  async close(designerUser: AuthUser, taskId: string, reason: string) {
    const task = await this.access.openAs(designerUser, taskId, 'DESIGNER');
    const closeReason = reason.trim();
    if (!closeReason) throw new BadRequestException('A reason is needed');

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.task.updateMany({
        where: { id: taskId, status: 'ASSIGNED' },
        data: { status: 'CLOSED', closedAt: this.clock.now(), closeReason },
      });
      if (!count) throw new ConflictException('This task is not open');

      // A manager may have paused this designer meanwhile, which stays as it is.
      await releaseDesigner(tx, task.designerId!);
      await this.reopenSession(tx, task);
    });

    this.announce(task);
  }

  /**
   * A whole-shirt task gives the session back to AI editing, where a new task can also
   * be made. A view task never moved the session, which stays at the views step.
   */
  async reopenSession(
    tx: Prisma.TransactionClient,
    task: { sessionId: string; targetViewId: string | null },
  ) {
    if (task.targetViewId) return;
    await tx.designSession.updateMany({
      where: { id: task.sessionId, status: 'DESIGNER' },
      data: { status: 'ANSWERED' },
    });
  }

  /**
   * Keep the assignment and first reply atomic. A competing reply rolls back in full. A
   * designer can hold several tasks (owner's choice, 2026-12-22); only Paused stops new ones.
   */
  async claim(designerId: string, taskId: string, reply?: string): Promise<ClaimResult> {
    let result;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const designer = await tx.designerProfile.updateMany({
          where: { id: designerId, state: { not: 'PAUSED' } },
          data: { state: 'BUSY' },
        });
        if (!designer.count) throw new ClaimRefused('designer-paused');

        const assigned = await tx.task.updateMany({
          where: { id: taskId, status: 'WAITING' },
          data: { status: 'ASSIGNED', designerId, assignedAt: this.clock.now() },
        });
        // Throwing rolls back the designer's state.
        if (!assigned.count) throw new ClaimRefused('already-taken');

        const task = await tx.task.findUniqueOrThrow({
          where: { id: taskId },
          include: { designer: true },
        });
        const message = reply
          ? await tx.taskMessage.create({
              data: {
                taskId,
                senderId: task.designer!.userId,
                kind: 'TEXT',
                text: reply,
                createdAt: this.clock.now(),
              },
              include: { sender: { select: { name: true, role: true } } },
            })
          : null;
        return { task, message };
      });
    } catch (error) {
      if (error instanceof ClaimRefused) return { ok: false, reason: error.reason };
      throw error;
    }

    const { task, message } = result;
    if (message) {
      const { sender, ...fields } = message;
      const event = {
        ...fields,
        senderName: sender.name,
        senderRole: sender.role,
        imageUrl: null,
        attachment: null,
      };
      this.realtime.emitToUser(task.customerId, 'task.message', event);
      this.realtime.emitToUser(message.senderId, 'task.message', event);
    }
    this.announce(task);
    return { ok: true, taskId };
  }

  /** Only a nudge: both pages reload the task, so a missed event loses nothing. */
  announce(task: {
    id: string;
    sessionId: string;
    customerId: string;
    designer?: { userId: string } | null;
  }) {
    const event = { sessionId: task.sessionId, taskId: task.id };
    this.realtime.emitToUser(task.customerId, TASK_EVENT, event);
    if (task.designer) this.realtime.emitToUser(task.designer.userId, TASK_EVENT, event);
    // Taken, cancelled, closed or back in the queue: the waiting list may differ.
    this.queueChanged();
  }

  queueChanged() {
    this.realtime.emitToRole(Role.DESIGNER, TASK_QUEUE_EVENT, {});
  }

  /** The customer's latest whole-shirt task. View tasks belong to their views. */
  async forSession(sessionId: string) {
    const task = await this.prisma.task.findFirst({
      where: { sessionId, targetViewId: null },
      orderBy: { createdAt: 'desc' },
      include: { designer: { include: { user: { select: { name: true } } } } },
    });
    return task ? this.summary(task) : null;
  }

  /** The latest task of each view that has had one, by view id. */
  async forViews(sessionId: string) {
    const tasks = await this.prisma.task.findMany({
      where: { sessionId, targetViewId: { not: null } },
      orderBy: { createdAt: 'desc' },
      include: { designer: { include: { user: { select: { name: true } } } } },
    });
    const latest = new Map<string, SummaryTask>();
    for (const task of tasks) {
      if (!latest.has(task.targetViewId!)) latest.set(task.targetViewId!, task);
    }
    const entries = await Promise.all(
      [...latest].map(async ([viewId, task]) => [viewId, await this.summary(task)] as const),
    );
    return Object.fromEntries(entries);
  }

  /** Why a waiting task may wait longer right now. */
  async waitReason() {
    if (!isWorkingHours(this.clock.now())) return 'out-of-hours' as const;
    // A designer who already has customers can take more, so only Paused ones do not count.
    const working = await this.prisma.designerProfile.count({
      where: { state: { not: 'PAUSED' }, user: { active: true } },
    });
    return working ? null : ('no-working-designer' as const);
  }

  /** What the customer sees about a task. */
  private async summary(task: SummaryTask) {
    const waiting = task.status === 'WAITING';
    return {
      id: task.id,
      status: task.status,
      requirement: task.requirement,
      createdAt: task.createdAt,
      designerName: task.designer?.user.name ?? null,
      waitReason: waiting ? await this.waitReason() : null,
      noTakerNotice: waiting && task.noTakerNoticeAt !== null,
      closeReason: task.closeReason,
      cancelReason: task.cancelReason,
    };
  }
}
