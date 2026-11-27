import { BadRequestException, Injectable } from '@nestjs/common';
import { Clock } from '../common/clock.js';
import { vietnamDayKey } from '../common/vietnam-time.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 366;

/** A range of Vietnam days, both ends included, as YYYY-MM-DD. */
export interface DayRange {
  from?: string;
  to?: string;
}

/**
 * Phase 9 figures, in formats this part proposes (owner's choice, 2026-11-27) for Person 1's
 * dashboard and Person 2's AI statistics. Times are stored in UTC; days are Vietnam days.
 */
@Injectable()
export class StatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  /** Each designer's work in the range. Averages are null when there is nothing to average. */
  async designers(range: DayRange) {
    const { from, to, start, end } = this.range(range);
    const rows = await this.prisma.$queryRaw<
      {
        userId: string;
        name: string;
        state: string;
        taken: number;
        done: number;
        closed: number;
        returned: number;
        avgTakeMinutes: number | null;
        avgWorkHours: number | null;
      }[]
    >`
      SELECT u.id AS "userId", u.name, p.state::text AS state,
        count(t.id) FILTER (WHERE t."assignedAt" >= ${start} AND t."assignedAt" < ${end})::int AS taken,
        count(t.id) FILTER (WHERE t.status = 'DONE' AND t."doneAt" >= ${start} AND t."doneAt" < ${end})::int AS done,
        count(t.id) FILTER (WHERE t.status = 'CLOSED' AND t."closedAt" >= ${start} AND t."closedAt" < ${end})::int AS closed,
        (SELECT count(*) FROM "AuditLog" a
          WHERE a.action = 'TASK_REQUEUED' AND a.data ->> 'designerId' = p.id
            AND a."createdAt" >= ${start} AND a."createdAt" < ${end})::int AS returned,
        round((avg(extract(epoch FROM t."assignedAt" - t."queuedAt"))
          FILTER (WHERE t."assignedAt" >= ${start} AND t."assignedAt" < ${end}) / 60)::numeric, 1)::float8
          AS "avgTakeMinutes",
        round((avg(extract(epoch FROM t."doneAt" - t."assignedAt"))
          FILTER (WHERE t.status = 'DONE' AND t."doneAt" >= ${start} AND t."doneAt" < ${end}) / 3600)::numeric, 1)::float8
          AS "avgWorkHours"
      FROM "DesignerProfile" p
      JOIN "User" u ON u.id = p."userId"
      LEFT JOIN "Task" t ON t."designerId" = p.id
      WHERE u.role = 'DESIGNER'
      GROUP BY p.id, u.id, u.name, p.state
      ORDER BY u.name`;
    return { from, to, designers: rows };
  }

  /** One row per Vietnam day in the range, days with nothing included. */
  async daily(range: DayRange) {
    const { from, to } = this.range(range);
    const days = await this.prisma.$queryRaw<
      {
        day: string;
        tasksCreated: number;
        tasksDone: number;
        tasksClosed: number;
        tasksCancelled: number;
        aiImages: number;
        aiFailed: number;
        aiCostUsd: number;
        ordersCreated: number;
        ordersConfirmed: number;
      }[]
    >`
      WITH days AS (
        SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS day
      ),
      local AS (SELECT 'Asia/Ho_Chi_Minh'::text AS zone)
      SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
        (SELECT count(*) FROM "Task" t, local
          WHERE (t."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE local.zone)::date = d.day)::int AS "tasksCreated",
        (SELECT count(*) FROM "Task" t, local WHERE t.status = 'DONE'
          AND (t."doneAt" AT TIME ZONE 'UTC' AT TIME ZONE local.zone)::date = d.day)::int AS "tasksDone",
        (SELECT count(*) FROM "Task" t, local WHERE t.status = 'CLOSED'
          AND (t."closedAt" AT TIME ZONE 'UTC' AT TIME ZONE local.zone)::date = d.day)::int AS "tasksClosed",
        (SELECT count(*) FROM "Task" t, local WHERE t.status = 'CANCELLED'
          AND (t."cancelledAt" AT TIME ZONE 'UTC' AT TIME ZONE local.zone)::date = d.day)::int AS "tasksCancelled",
        (SELECT count(*) FROM "AiJob" j, local
          WHERE (j."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE local.zone)::date = d.day)::int AS "aiImages",
        (SELECT count(*) FROM "AiJob" j, local WHERE j.status = 'FAILED'
          AND (j."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE local.zone)::date = d.day)::int AS "aiFailed",
        (SELECT coalesce(sum(j."costUsd"), 0) FROM "AiJob" j, local
          WHERE (j."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE local.zone)::date = d.day)::float8 AS "aiCostUsd",
        (SELECT count(*) FROM "Order" o, local
          WHERE (o."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE local.zone)::date = d.day)::int AS "ordersCreated",
        (SELECT count(*) FROM "OrderEvent" e, local WHERE e.action = 'CONFIRM'
          AND (e."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE local.zone)::date = d.day)::int AS "ordersConfirmed"
      FROM days d
      ORDER BY d.day`;
    return { from, to, days };
  }

  /** Defaults to the last 30 days up to today; at most a year at once. */
  private range({ from, to }: DayRange) {
    const today = vietnamDayKey(this.clock.now());
    const last = to ?? today;
    const first =
      from ?? vietnamDayKey(new Date(Date.parse(`${last}T12:00:00+07:00`) - 29 * DAY_MS));
    const start = new Date(`${first}T00:00:00+07:00`);
    const end = new Date(Date.parse(`${last}T00:00:00+07:00`) + DAY_MS);
    const days = (end.getTime() - start.getTime()) / DAY_MS;
    if (Number.isNaN(days) || days < 1) throw new BadRequestException({ code: 'bad-range' });
    if (days > MAX_DAYS) throw new BadRequestException({ code: 'range-too-long' });
    return { from: first, to: last, start, end };
  }
}
