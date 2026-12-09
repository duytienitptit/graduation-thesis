import { Injectable } from '@nestjs/common';
import { pageArgs } from '../common/paging.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** The admin's dashboard figures, AI jobs and audit log. */
@Injectable()
export class AdminReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The figures from FaxTech-1's dashboard, counted from this project's tables. */
  async stats() {
    const db = this.prisma;
    const [
      users,
      designers,
      freeDesigners,
      designSessions,
      aiJobs,
      failedAiJobs,
      waitingTasks,
      activeTasks,
      untakenTasks,
      silentTasks,
      orders,
      confirmedOrders,
      revenue,
    ] = await Promise.all([
      db.user.count(),
      db.user.count({ where: { role: Role.DESIGNER } }),
      db.designerProfile.count({
        where: { state: 'FREE', user: { role: Role.DESIGNER, active: true } },
      }),
      db.designSession.count(),
      db.aiJob.count(),
      db.aiJob.count({ where: { status: 'FAILED' } }),
      db.task.count({ where: { status: 'WAITING' } }),
      db.task.count({ where: { status: 'ASSIGNED' } }),
      // The task checks' signals: nobody took it in 2 working hours, or the designer went silent.
      db.task.count({ where: { status: 'WAITING', noTakerNoticeAt: { not: null } } }),
      db.task.count({ where: { status: 'ASSIGNED', silenceAlertAt: { not: null } } }),
      db.order.count(),
      db.order.count({
        where: {
          status: {
            in: ['CONFIRMED', 'HANDED_OFF', 'RECEIVED', 'IN_PRODUCTION', 'PRODUCED', 'SHIPPED'],
          },
        },
      }),
      // Confirmed onwards, at each order's current price.
      db.$queryRaw<{ total: bigint | null }[]>`
        SELECT SUM(("snapshot" -> 'quote' ->> 'total')::bigint) AS total
        FROM "Order" WHERE "status" IN ('CONFIRMED', 'HANDED_OFF', 'RECEIVED', 'IN_PRODUCTION', 'PRODUCED', 'SHIPPED')`,
    ]);
    return {
      users,
      designers,
      freeDesigners,
      designSessions,
      aiJobs,
      failedAiJobs,
      waitingTasks,
      activeTasks,
      slowTasks: untakenTasks + silentTasks,
      orders,
      confirmedOrders,
      revenue: Number(revenue[0]?.total ?? 0),
    };
  }

  async aiJobs(page: number) {
    const jobs = await this.prisma.aiJob.findMany({
      orderBy: { createdAt: 'desc' },
      ...pageArgs(page),
      include: { customer: { select: { id: true, name: true, email: true } } },
    });
    return jobs.map(({ costUsd, ...job }) => ({
      id: job.id,
      sessionId: job.sessionId,
      customer: job.customer,
      kind: job.kind,
      status: job.status,
      model: job.model,
      error: job.error,
      costUsd: costUsd === null ? null : Number(costUsd),
      durationMs: job.durationMs,
      attempts: job.attempts,
      createdAt: job.createdAt,
      finishedAt: job.finishedAt,
    }));
  }

  auditLog(page: number) {
    return this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      ...pageArgs(page),
      include: { actor: { select: { id: true, name: true, email: true } } },
    });
  }
}
