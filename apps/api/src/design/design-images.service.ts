import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ImageJobsService } from '../ai/image-jobs.service.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TasksService } from '../task/tasks.service.js';
import { Answers } from './answers.js';
import { DesignSessionService, SpecSnapshot } from './design-session.service.js';
import {
  buildEditPrompt,
  buildFirstImagePrompt,
  buildRedrawTextPrompt,
  printedTexts,
} from './prompt-builder.js';
import { TemplatesService } from './templates.service.js';

/** Shown in the version list under an image made by "Vẽ lại chữ". */
export const REDRAW_TEXT_REQUEST = 'Vẽ lại chữ';

@Injectable()
export class DesignImagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: DesignSessionService,
    private readonly jobs: ImageJobsService,
    private readonly files: FilesPort,
    private readonly tasks: TasksService,
    private readonly templates: TemplatesService,
  ) {}

  /** Starting over is allowed only until a first image exists; after that it is an edit. */
  async createFirst(customer: AuthUser, sessionId: string) {
    const session = await this.sessions.getOwn(customer, sessionId);
    if (session.status !== 'ANSWERED') throw new ConflictException('Answers are not submitted');

    const versions = await this.prisma.designVersion.count({ where: { sessionId } });
    if (versions) throw new ConflictException('This session already has an image');

    const answers = session.answers as unknown as Answers;
    const template = await this.templates.find(
      typeof answers.template === 'string' ? answers.template : null,
    );
    const built = buildFirstImagePrompt(session.specSnapshot as unknown as SpecSnapshot, answers, {
      template,
      templateImage: !!template && this.templates.hasImage(template),
    });
    return this.jobs.enqueue({
      sessionId,
      customerId: customer.id,
      kind: 'CREATE',
      ...built,
    });
  }

  async edit(customer: AuthUser, sessionId: string, versionId: string, request: string) {
    const editRequest = request.trim();
    if (!editRequest) throw new BadRequestException('Edit request is empty');
    return this.enqueueEdit(customer, sessionId, versionId, editRequest, () =>
      buildEditPrompt(editRequest),
    );
  }

  /** "Vẽ lại chữ": an AI edit that redraws the answers' front texts, letter by letter. 1 credit. */
  async redrawText(customer: AuthUser, sessionId: string, versionId: string) {
    return this.enqueueEdit(customer, sessionId, versionId, REDRAW_TEXT_REQUEST, (answers) => {
      const prompt = buildRedrawTextPrompt(answers);
      if (!prompt) throw new BadRequestException('The answers put no text on the front');
      return prompt;
    });
  }

  private async enqueueEdit(
    customer: AuthUser,
    sessionId: string,
    versionId: string,
    editRequest: string,
    prompt: (answers: Answers) => string,
  ) {
    const session = await this.sessions.getOwn(customer, sessionId);
    if (session.status !== 'ANSWERED') {
      throw new ConflictException('The main image is already chosen');
    }
    const parent = await this.prisma.designVersion.findFirst({
      where: { id: versionId, sessionId },
    });
    if (!parent) throw new NotFoundException('Version not found');

    const answers = session.answers as unknown as Answers;
    const built = prompt(answers);
    const { referenceFileIds } = buildFirstImagePrompt(
      session.specSnapshot as unknown as SpecSnapshot,
      answers,
    );
    return this.jobs.enqueue({
      sessionId,
      customerId: customer.id,
      kind: 'EDIT',
      prompt: built,
      referenceFileIds,
      parentVersionId: parent.id,
      editRequest,
    });
  }

  /** Everything the screen needs, so it can reload after any missed live event. */
  async workspace(user: AuthUser, sessionId: string) {
    const session = await this.sessions.get(user, sessionId);
    const [versions, latestJob, usage, views, locked, task] = await Promise.all([
      this.prisma.designVersion.findMany({
        // View images belong to their view, not to the editing history.
        where: { sessionId, source: 'AI', NOT: { aiJob: { kind: 'VIEW' } } },
        orderBy: { createdAt: 'asc' },
        include: { aiJob: { select: { editRequest: true } } },
      }),
      this.prisma.aiJob.findFirst({
        where: { sessionId, kind: { not: 'VIEW' } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, status: true, kind: true, error: true },
      }),
      this.jobs.usage(session.customerId),
      this.prisma.productView.findMany({
        where: { sessionId },
        orderBy: [{ type: 'asc' }, { position: 'asc' }],
        include: {
          version: { select: { fileId: true, source: true } },
          aiJobs: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true } },
        },
      }),
      this.prisma.lockedProduct.findUnique({ where: { sessionId }, select: { id: true } }),
      this.tasks.forSession(sessionId),
    ]);
    const viewTasks = await this.tasks.forViews(sessionId);

    return {
      status: session.status,
      kitSpecs: (session.specSnapshot as unknown as SpecSnapshot).kitOrder
        ? session.specSnapshot
        : null,
      lockedProductId: locked?.id ?? null,
      // The texts the AI prints from the answers. The screen warns that the AI can get
      // letters or accents wrong, and offers "Vẽ lại chữ" when the front has any.
      printedTexts: printedTexts(session.answers as unknown as Answers),
      task,
      versions: await Promise.all(
        versions.map(async (version) => ({
          id: version.id,
          parentVersionId: version.parentVersionId,
          source: version.source,
          editRequest: version.aiJob?.editRequest ?? null,
          createdAt: version.createdAt,
          imageUrl: (await this.files.getLink(version.fileId)).url,
        })),
      ),
      latestJob: latestJob && {
        id: latestJob.id,
        kind: latestJob.kind,
        status: latestJob.status,
        connectionFailed:
          latestJob.status === 'FAILED' &&
          !!latestJob.error?.startsWith('Image API could not be reached'),
      },
      usage,
      views: await Promise.all(
        views.map(async (view) => ({
          id: view.id,
          type: view.type,
          position: view.position,
          status: view.status,
          description: view.description,
          versionId: view.versionId,
          source: view.version?.source ?? null,
          jobStatus: view.aiJobs[0]?.status ?? null,
          task: viewTasks[view.id] ?? null,
          imageUrl: view.version ? (await this.files.getLink(view.version.fileId)).url : null,
        })),
      ),
    };
  }
}
