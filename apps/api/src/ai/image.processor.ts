import { readFile } from 'node:fs/promises';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, UnrecoverableError } from 'bullmq';
import { Clock } from '../common/clock.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { showInView } from '../design/show-in-view.js';
import {
  BLANK_REFERENCE,
  blankImagePath,
  parseTemplateReference,
  TEMPLATE_REFERENCE,
} from '../design/templates.js';
import { TemplatesService } from '../design/templates.service.js';
import { IMAGE_JOB_ATTEMPTS, IMAGE_QUEUE, ImageJobsService } from './image-jobs.service.js';
import { ImageProvider, ImageProviderError } from './image-provider.js';

export const IMAGE_JOB_EVENT = 'design.image-job';

@Processor(IMAGE_QUEUE, { concurrency: 3 })
export class ImageProcessor extends WorkerHost {
  private readonly logger = new Logger(ImageProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: ImageProvider,
    private readonly files: FilesPort,
    private readonly realtime: RealtimeGateway,
    private readonly clock: Clock,
    private readonly templates: TemplatesService,
    private readonly jobs: ImageJobsService,
  ) {
    super();
  }

  async process(queued: Job<{ aiJobId: string }>) {
    const job = await this.prisma.aiJob.findUnique({ where: { id: queued.data.aiJobId } });
    if (!job || job.status === 'DONE' || job.status === 'FAILED') return;

    const started = Date.now();
    await this.prisma.aiJob.update({
      where: { id: job.id },
      data: { status: 'RUNNING', attempts: { increment: 1 } },
    });
    this.notify(job, 'RUNNING');

    try {
      const parent = job.parentVersionId
        ? await this.prisma.designVersion.findUniqueOrThrow({
            where: { id: job.parentVersionId },
          })
        : null;
      const fileIds = [...(parent ? [parent.fileId] : []), ...job.referenceFileIds];
      const images = await Promise.all(fileIds.map((id) => this.readReference(id)));

      const result = await this.provider.generate({
        prompt: job.prompt,
        images,
        mask: job.maskFileId ? await this.files.readImage(job.maskFileId) : undefined,
        attempt: queued.attemptsMade,
      });
      const fileId = await this.files.saveImage(job.customerId, result.image);

      const done = await this.prisma.$transaction(async (tx) => {
        const version = await tx.designVersion.create({
          data: {
            sessionId: job.sessionId,
            parentVersionId: job.parentVersionId,
            fileId,
            source: 'AI',
            prompt: job.prompt,
          },
        });
        const done = await tx.aiJob.update({
          where: { id: job.id },
          data: {
            status: 'DONE',
            versionId: version.id,
            model: result.model,
            costUsd: result.costUsd,
            durationMs: Date.now() - started,
            error: null,
            finishedAt: this.clock.now(),
          },
        });
        if (job.viewId) {
          await showInView(tx, job.viewId, version.id);
        }
        return done;
      });
      // Before the page is told, so it finds the views that follow already running. The image is
      // saved, so a failure here never fails the job: the customer can go on by hand.
      await this.jobs
        .done(done)
        .catch((error: unknown) => this.logger.error(`After job ${job.id}: ${String(error)}`));
      this.notify(job, 'DONE');
    } catch (error) {
      const retryable = !(error instanceof ImageProviderError) || error.retryable;
      const message = error instanceof Error ? error.message : String(error);

      if (retryable && queued.attemptsMade + 1 < IMAGE_JOB_ATTEMPTS) {
        await this.prisma.aiJob.update({
          where: { id: job.id },
          data: { status: 'QUEUED', error: message },
        });
        throw error;
      }

      await this.prisma.aiJob.update({
        where: { id: job.id },
        data: {
          status: 'FAILED',
          error: message,
          durationMs: Date.now() - started,
          finishedAt: this.clock.now(),
        },
      });
      this.notify(job, 'FAILED');
      throw new UnrecoverableError(message);
    }
  }

  /** Only a nudge: the page reloads its state, so a missed event loses nothing. */
  /** A stored file, or a template or blank shirt picture that ships with the API. */
  private async readReference(id: string) {
    if (id.startsWith(BLANK_REFERENCE)) {
      const path = blankImagePath(id.slice(BLANK_REFERENCE.length));
      if (!path) throw new Error(`Unknown blank shirt ${id}`);
      return { mimeType: 'image/webp', data: await readFile(path) };
    }
    if (!id.startsWith(TEMPLATE_REFERENCE)) return this.files.readImage(id);
    const { id: templateId, side } = parseTemplateReference(id);
    // Only templates in the table are read, so a job can never read another file.
    const template = await this.templates.find(templateId);
    if (!template) throw new Error(`Unknown template ${templateId}`);
    return side === 'back'
      ? this.templates.readBackImage(template)
      : this.templates.readImage(template);
  }

  private notify(job: { id: string; sessionId: string; customerId: string }, status: string) {
    this.realtime.emitToUser(job.customerId, IMAGE_JOB_EVENT, {
      jobId: job.id,
      sessionId: job.sessionId,
      status,
    });
  }
}
