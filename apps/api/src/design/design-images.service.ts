import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { KIT_TURNS, type EditRegion } from '@shirt-design/shared';
import { ImageJobsService } from '../ai/image-jobs.service.js';
import { PromptCheckEntry, PromptChecker, promptRejected } from '../ai/prompt-checker.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TasksService } from '../task/tasks.service.js';
import { Answers } from './answers.js';
import { assertBackAnswered } from './back-answers.js';
import { DesignViewsService } from './design-views.service.js';
import { parseRegion, saveRegionMask } from './edit-region.js';
import { DesignSessionService, SpecSnapshot } from './design-session.service.js';
import {
  buildEditPrompt,
  buildFirstImagePrompt,
  buildKitFrontPrompt,
  buildOwnPrintPrompt,
  buildPrintRecolourPrompt,
  buildRedrawTextPrompt,
  printedTexts,
} from './prompt-builder.js';
import { blankImagePath, type DesignTemplate } from './templates.js';
import { TemplatesService } from './templates.service.js';

/** Shown in the version list under an image made by "Vẽ lại chữ". */
export const REDRAW_TEXT_REQUEST = 'Vẽ lại chữ';
/** The same, for a gallery print whose picture was made again. */
export const REMAKE_REQUEST = 'Tạo lại ảnh';

const templateId = (answers: Answers | null) =>
  typeof answers?.template === 'string' ? answers.template : null;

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
   * back and the close-up once a custom kit's front is done. A print from the gallery in its own
   * colour needs no first image either: its picture is the front. In another colour the AI makes the
   * picture, and may make it again, because the customer cannot edit such a print.
   */
  async createFirst(customer: AuthUser, sessionId: string) {
    const session = await this.sessions.getOwn(customer, sessionId);
    if (session.status !== 'ANSWERED') throw new ConflictException('Answers are not submitted');

    const answers = session.answers as unknown as Answers;
    const template = await this.templates.find(templateId(answers));
    const specs = session.specSnapshot as unknown as SpecSnapshot;
    const print = this.isGalleryPrint(specs, template);
    const versions = await this.prisma.designVersion.count({ where: { sessionId } });
    if (versions) {
      if (!print) throw new ConflictException('This session already has an image');
      return this.jobs.enqueue({
        sessionId,
        customerId: customer.id,
        kind: 'EDIT',
        editRequest: REMAKE_REQUEST,
        ...buildPrintRecolourPrompt(specs, template),
      });
    }
    if (template?.kitGroup === 'national' || (print && template.colour === specs.colour.id))
      return this.views.startFromPicture(customer, sessionId, template!);
    const custom = template?.kitGroup === 'custom';
    if (custom) assertBackAnswered(session);
    const ownPrint =
      specs.product.shirtType === 'PRINTED' && !template && !!blankImagePath(specs.colour.id);
    const built = custom
      ? buildKitFrontPrompt(answers, template)
      : print
        ? buildPrintRecolourPrompt(specs, template)
        : ownPrint
          ? buildOwnPrintPrompt(specs, answers)
          : buildFirstImagePrompt(specs, answers, {
              template,
              templateImage: !!template && this.templates.hasImage(template),
            });
    return this.jobs.enqueue(
      { sessionId, customerId: customer.id, kind: 'CREATE', ...built },
      custom ? KIT_TURNS.custom : 1,
    );
  }

  usage(customerId: string) {
    return this.jobs.usage(customerId);
  }

  /** A print from the gallery: only its shirt changes colour, so its print is never edited. */
  private isGalleryPrint(
    specs: SpecSnapshot,
    template: DesignTemplate | null,
  ): template is DesignTemplate {
    return (
      specs.product?.shirtType === 'PRINTED' && !!template && this.templates.hasImage(template)
    );
  }

  /** With `region`, the box the customer drew, only that part of the image may change. */
  async edit(
    customer: AuthUser,
    sessionId: string,
    versionId: string,
    request: string,
    region?: Record<string, unknown>,
  ) {
    const editRequest = request.trim();
    if (!editRequest) throw new BadRequestException('Edit request is empty');
    const box = region && parseRegion(region);
    return this.enqueueEdit(
      customer,
      sessionId,
      versionId,
      editRequest,
      () => buildEditPrompt(editRequest, !!box),
      [{ id: 'request', label: 'Yêu cầu sửa ảnh', text: editRequest }],
      box,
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
    box?: EditRegion,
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
    const specs = session.specSnapshot as unknown as SpecSnapshot;
    if (this.isGalleryPrint(specs, await this.templates.find(templateId(answers)))) {
      throw new ConflictException({
        code: 'gallery-print',
        message: 'A print from the gallery only changes its shirt colour',
      });
    }
    const verdict = await this.promptChecker.check(typed);
    if (!verdict.ok) throw promptRejected(verdict);

    const built = prompt(answers);
    const { referenceFileIds } = buildFirstImagePrompt(specs, answers);
    let maskFileId: string | undefined;
    if (box) {
      // Before the mask is stored, so a press without turns leaves no file behind.
      await this.jobs.assertTurns(customer.id, 1);
      maskFileId = await saveRegionMask(this.files, customer.id, parent.fileId, box);
    }
    return this.jobs.enqueue({
      sessionId,
      customerId: customer.id,
      kind: 'EDIT',
      prompt: built,
      referenceFileIds,
      parentVersionId: parent.id,
      maskFileId,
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
    const outdated = await this.views.outdatedVersions(sessionId);
    const front = views.find((view) => view.type === 'FRONT');
    const template = await this.templates.find(templateId(session.answers as unknown as Answers));

    return {
      status: session.status,
      // A kit with its own lettering: the screen then offers no fonts for the back.
      kitGroup: template?.kitGroup ?? null,
      // The screen then offers "Tạo lại ảnh" in place of the box for an AI edit.
      galleryPrint: this.isGalleryPrint(session.specSnapshot as unknown as SpecSnapshot, template),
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
          outdated: !!view.versionId && outdated.has(view.versionId),
          jobStatus: view.aiJobs[0]?.status ?? null,
          task: viewTasks[view.id] ?? null,
          imageUrl: view.version ? (await this.files.getLink(view.version.fileId)).url : null,
          versions: await this.views.versionsOf(view, outdated),
        })),
      ),
    };
  }
}
