import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { KIT_TURNS } from '@shirt-design/shared';
import { ImageJobsService } from '../ai/image-jobs.service.js';
import { PromptCheckEntry, PromptChecker, promptRejected } from '../ai/prompt-checker.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TasksService } from '../task/tasks.service.js';
import { Answers } from './answers.js';
import { assertBackAnswered } from './back-answers.js';
import { DesignViewsService } from './design-views.service.js';
import { DesignSessionService, SpecSnapshot } from './design-session.service.js';
import {
  buildEditPrompt,
  buildFirstImagePrompt,
  buildKitFrontPrompt,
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
    private readonly views: DesignViewsService,
    private readonly promptChecker: PromptChecker,
  ) {}

  /**
   * Starting over is allowed only until a first image exists; after that it is an edit.
   * A kit makes all 3 pictures from this one press: `DesignViewsService.continueKit` starts the
   * back and the close-up once a custom kit's front is done.
   */
  async createFirst(customer: AuthUser, sessionId: string) {
    const session = await this.sessions.getOwn(customer, sessionId);
    if (session.status !== 'ANSWERED') throw new ConflictException('Answers are not submitted');

    const versions = await this.prisma.designVersion.count({ where: { sessionId } });
    if (versions) throw new ConflictException('This session already has an image');

    const answers = session.answers as unknown as Answers;
    const template = await this.templates.find(
      typeof answers.template === 'string' ? answers.template : null,
    );
    if (template?.kitGroup === 'national')
      return this.views.startNationalKit(customer, sessionId, template);
    const custom = template?.kitGroup === 'custom';
    if (custom) assertBackAnswered(session);
    const built = custom
      ? buildKitFrontPrompt(answers, template)
      : buildFirstImagePrompt(session.specSnapshot as unknown as SpecSnapshot, answers, {
          template,
          templateImage: !!template && this.templates.hasImage(template),
        });
    return this.jobs.enqueue(
      { sessionId, customerId: customer.id, kind: 'CREATE', ...built },
      custom ? KIT_TURNS.custom : 1,
    );
  }

  async edit(customer: AuthUser, sessionId: string, versionId: string, request: string) {
    const editRequest = request.trim();
    if (!editRequest) throw new BadRequestException('Edit request is empty');
    return this.enqueueEdit(
      customer,
      sessionId,
      versionId,
      editRequest,
      () => buildEditPrompt(editRequest),
      [{ id: 'request', label: 'Yêu cầu sửa ảnh', text: editRequest }],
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
    /** What the customer typed, checked once the session and version are known to be theirs. */
    typed: PromptCheckEntry[] = [],
  ) {
    const session = await this.sessions.getOwn(customer, sessionId);
    if (session.status !== 'ANSWERED') {
      throw new ConflictException('The main image is already chosen');
    }
    const parent = await this.prisma.designVersion.findFirst({
      where: { id: versionId, sessionId },
    });
    if (!parent) throw new NotFoundException('Version not found');
    const verdict = await this.promptChecker.check(typed);
    if (!verdict.ok) throw promptRejected(verdict);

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
    const outdated = await this.views.outdatedViews(sessionId);
    const front = views.find((view) => view.type === 'FRONT');
    const template = await this.templates.find(
      (session.answers as unknown as Answers).template as string | undefined,
    );

    return {
      status: session.status,
      // A kit with its own lettering: the screen then offers no fonts for the back.
      kitGroup: template?.kitGroup ?? null,
      kitSpecs: (session.specSnapshot as unknown as SpecSnapshot).kitOrder
        ? session.specSnapshot
        : null,
      lockedProductId: locked?.id ?? null,
      // The designer who made the whole shirt described the back, so the customer is not asked.
      // One asked for the front alone said nothing about it.
      designerBack: front?.version?.source === 'DESIGNER' && !viewTasks[front.id],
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
          // Drawn from a front that has changed since, so it may not match any more.
          outdated: outdated.has(view.id),
          jobStatus: view.aiJobs[0]?.status ?? null,
          task: viewTasks[view.id] ?? null,
          imageUrl: view.version ? (await this.files.getLink(view.version.fileId)).url : null,
        })),
      ),
    };
  }
}
