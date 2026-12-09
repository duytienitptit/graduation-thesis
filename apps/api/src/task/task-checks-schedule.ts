import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Queue } from 'bullmq';
import { TaskChecksService } from './task-checks.service.js';

/** The queue keeps its old name, so a Redis that ran the Telegram dispatch is reused. */
export const TASK_CHECKS_QUEUE = 'task-dispatch';
export const TASK_CHECKS_JOB = 'task-checks';
export const TASK_CHECKS_EVERY_MS = 10 * 60 * 1000;
/** The 09:00 Telegram dispatch, removed with Telegram on 2026-12-09. */
const OLD_DAILY_DISPATCH_JOB = 'daily-dispatch';

/** Runs the time-based task checks every 10 minutes. */
@Injectable()
export class TaskChecksScheduler implements OnModuleInit {
  constructor(
    @InjectQueue(TASK_CHECKS_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.removeJobScheduler(OLD_DAILY_DISPATCH_JOB);
    // Tests run the checks themselves with a fixed clock, over their own tasks only.
    if (this.config.get('TASK_CHECKS_ENABLED') === 'false') return;
    await this.queue.upsertJobScheduler(
      TASK_CHECKS_JOB,
      { every: TASK_CHECKS_EVERY_MS },
      { name: TASK_CHECKS_JOB },
    );
  }
}

@Processor(TASK_CHECKS_QUEUE)
export class TaskChecksProcessor extends WorkerHost {
  constructor(private readonly checks: TaskChecksService) {
    super();
  }

  async process(job?: Job) {
    if (job?.name === TASK_CHECKS_JOB) await this.checks.run();
  }
}

export const TASK_CHECKS_PROVIDERS = [TaskChecksScheduler, TaskChecksProcessor];
