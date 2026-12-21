import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { KIT_TURNS } from '@shirt-design/shared';
import { ImageJobsService } from '../ai/image-jobs.service.js';
import { PromptCheckEntry, PromptChecker, promptRejected } from '../ai/prompt-checker.js';
import { Clock } from '../common/clock.js';
import type { AiJob, Prisma } from '../generated/prisma/client.js';
import { Role } from '../generated/prisma/enums.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TaskAccessService } from '../task/task-access.service.js';
import { lockSession, OPEN_TASK_STATUSES, TasksService } from '../task/tasks.service.js';
import { Answers, uploadedFileIds } from './answers.js';
import { assertBackAnswered, typedBackAnswers, withBackAnswers } from './back-answers.js';
import { DesignSessionService, SpecSnapshot } from './design-session.service.js';
import {
  buildBackPrompt,
  buildCloseUpPrompt,
  buildExtraViewPrompt,
  buildKitBackPrompt,
  buildKitFrontPrompt,
  buildViewEditPrompt,
  viewTexts,
} from './prompt-builder.js';
import { QUESTION_SETS } from './question-sets.js';
import { showInView } from './show-in-view.js';
import type { DesignTemplate } from './templates.js';
import { TemplatesService } from './templates.service.js';

const GENERATED_VIEWS = ['BACK', 'CLOSE_UP'] as const;
const REQUIRED_VIEWS = ['FRONT', ...GENERATED_VIEWS] as const;

/** Raw answers to the back questions; `withBackAnswers` checks them. */
type BackInput = Record<string, unknown>;

@Injectable()
export class DesignViewsService implements OnModuleInit {
  private readonly logger = new Logger(DesignViewsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: DesignSessionService,
    private readonly jobs: ImageJobsService,
    private readonly files: FilesPort,
    private readonly access: TaskAccessService,
    private readonly tasks: TasksService,
    private readonly clock: Clock,
    private readonly promptChecker: PromptChecker,
    private readonly templates: TemplatesService,
  ) {}

  onModuleInit() {
    this.jobs.onDone((job) => this.continueKit(job));
  }

  /**
   * One press makes all 3 pictures of a custom kit: when its first front is done, it becomes the
   * front view, waiting for approval like the others, and the back and close-up start from it.
   * A front that failed never gets here, so the session stays where the customer can try again.
   */
  private async continueKit(job: AiJob) {
    if (job.kind !== 'CREATE' || !job.versionId) return;
    const session = await this.prisma.designSession.findUniqueOrThrow({
      where: { id: job.sessionId },
    });
    const answers = session.answers as Answers;
    const template = await this.templates.find(answers.template as string | undefined);
    if (template?.kitGroup !== 'custom') return;

    const views = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.designSession.updateMany({
        where: { id: session.id, status: 'ANSWERED', hiddenAt: null },
        data: { status: 'VIEWS' },
      });
      return count ? this.createViews(tx, session.id, job.versionId!, 'READY') : [];
    });
    await this.startViews(session, views);
  }

  /** Starts views nobody waits for here. One that does not start keeps a button of its own. */
  private async startViews(
    session: { id: string; customerId: string; answers: unknown },
    views: { id: string; type: string; description: string | null }[],
  ) {
    for (const view of views) {
      await this.startJob({ id: session.customerId }, session, view).catch((error: unknown) => {
        if (!isDailyLimit(error)) this.logger.warn(`View not started: ${String(error)}`);
      });
    }
  }

  /**
   * The OK image becomes the front view, already approved because the customer chose it.
   * This ends free editing. The close-up starts at once; so does a kit's back, whose name and
   * number are known already. Any other back waits for the customer to say what it prints.
   */
  async chooseMain(customer: AuthUser, sessionId: string, versionId: string) {
    const session = await this.sessions.getOwn(customer, sessionId);

    const version = await this.prisma.designVersion.findFirst({
      where: { id: versionId, sessionId },
    });
    if (!version) throw new NotFoundException('Version not found');

    const views = await this.prisma.$transaction(async (tx) => {
      const active = await tx.aiJob.count({
        where: { sessionId, status: { in: ['QUEUED', 'RUNNING'] } },
      });
      if (active) throw new ConflictException('An image is still being created');

      const { count } = await tx.designSession.updateMany({
        where: { id: sessionId, status: 'ANSWERED' },
        data: { status: 'VIEWS' },
      });
      if (!count) throw new ConflictException('A main image cannot be chosen now');

      return this.createViews(tx, sessionId, versionId);
    });

    const answers = session.answers as Answers;
    const template = await this.templates.find(answers.template as string | undefined);
    const backKnown = !!template?.kitGroup && !!answers.back_print;
    for (const view of views) {
      if (view.type === 'BACK' && !backKnown) continue;
      await this.generate(customer, sessionId, view.id).catch((error: unknown) => {
        // Out of credits: the view waits, and the customer starts it when credits return.
        if (!isDailyLimit(error)) throw error;
      });
    }
    return this.prisma.productView.findMany({ where: { sessionId } });
  }

  /**
   * A national team's kit: nothing on its front changes, so its own picture is the front, with no
   * AI turn. The back and the close-up start at once.
   */
  async startNationalKit(customer: AuthUser, sessionId: string, template: DesignTemplate) {
    const session = await this.sessions.getOwn(customer, sessionId);
    assertBackAnswered(session);
    await this.jobs.assertTurns(customer.id, KIT_TURNS.national);
    const fileId = await this.files.saveImage(
      customer.id,
      await this.templates.readImage(template),
    );
    const version = await this.prisma.$transaction(async (tx) => {
      await lockSession(tx, sessionId);
      if (await tx.designVersion.count({ where: { sessionId } })) {
        throw new ConflictException('This session already has an image');
      }
      return tx.designVersion.create({ data: { sessionId, fileId, source: 'AI' } });
    });
    await this.chooseMain(customer, sessionId, version.id);
    return { id: version.id };
  }

  /**
   * The designer's "Done". Ending the task, freeing the designer and starting the views
   * are one transaction, so a designer can never stay Busy on a finished task.
   */
  async finishTask(designer: AuthUser, taskId: string) {
    const task = await this.access.openAs(designer, taskId, 'DESIGNER');
    const viewTask = task.targetViewId !== null;

    const { views, finished } = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.task.updateMany({
        where: {
          id: taskId,
          status: 'ASSIGNED',
          finalVersionId: { not: null },
          ...(viewTask ? {} : { agreedVersionId: { not: null } }),
        },
        data: { status: 'DONE', doneAt: this.clock.now() },
      });
      if (!count) throw new ConflictException({ code: 'not-ready' });

      // A manager may have paused this designer meanwhile, which stays as it is.
      await tx.designerProfile.updateMany({
        where: { id: task.designerId!, state: 'BUSY' },
        data: { state: 'FREE' },
      });

      if (viewTask) {
        // The customer approves the designer's image like any other.
        const finished = await tx.task.findUniqueOrThrow({ where: { id: taskId } });
        const open = await tx.productView.count({
          where: { id: task.targetViewId!, status: { not: 'APPROVED' } },
        });
        if (open) await showInView(tx, task.targetViewId!, finished.finalVersionId!);
        return { views: [], finished };
      }

      const moved = await tx.designSession.updateMany({
        where: { id: task.sessionId, status: 'DESIGNER' },
        data: { status: 'VIEWS' },
      });
      if (!moved.count) throw new ConflictException('This session is not with a designer');

      const finished = await tx.task.findUniqueOrThrow({ where: { id: taskId } });
      const views = await this.createViews(tx, task.sessionId, finished.finalVersionId!);
      return { views, finished };
    });

    const session = await this.prisma.designSession.findUniqueOrThrow({
      where: { id: finished.sessionId },
    });
    // The task is finished whatever happens here.
    await this.startViews(session, views);

    this.tasks.announce(task);
  }

  /**
   * Starts a view that has no image yet, including after a failure or the daily limit.
   * `back` is what the back prints; it can be left out once it is saved, or when the front
   * came from a designer, whose own back content counts.
   */
  async generate(customer: AuthUser, sessionId: string, viewId: string, back?: BackInput) {
    const { session, view } = await this.viewForChange(customer, sessionId, viewId);
    if (view.status !== 'PENDING') throw new ConflictException('This view already has an image');
    if (back) return this.startJob(customer, await this.saveBack(session, view, back), view);
    if (view.type === 'BACK' && !(await this.hasDesignerBack(sessionId))) {
      assertBackAnswered(session);
    }
    return this.startJob(customer, session, view);
  }

  /**
   * "Tạo lại", for one unapproved view; approved views are never touched. With the customer's
   * note, the AI edits the view's current image as asked; without one, the view is drawn again
   * from the front, and a custom kit's front from the kit. New `back` content also draws it
   * again. 1 credit each time.
   */
  async regenerate(
    customer: AuthUser,
    sessionId: string,
    viewId: string,
    { note = '', back }: { note?: string; back?: BackInput } = {},
  ) {
    const { session, view } = await this.viewForChange(customer, sessionId, viewId);
    if (view.status !== 'READY') throw new ConflictException('Only a view waiting for approval');
    if (back) return this.startJob(customer, await this.saveBack(session, view, back), view);
    const request = note.trim();
    if (!request || !view.versionId) return this.startJob(customer, session, view);
    await this.checkTyped([{ id: 'note', label: 'Ghi chú khi tạo lại', text: request }]);

    // A back the designer described has no texts from the answers to hold it to.
    const designerBack = view.type === 'BACK' && (await this.hasDesignerBack(sessionId));
    return this.jobs.enqueue({
      sessionId,
      customerId: customer.id,
      kind: 'VIEW',
      viewId: view.id,
      parentVersionId: view.versionId,
      prompt: buildViewEditPrompt(
        request,
        designerBack ? [] : viewTexts(view.type, session.answers as Answers),
      ),
      referenceFileIds: [],
      editRequest: request,
    });
  }

  async approve(customer: AuthUser, sessionId: string, viewId: string) {
    await this.viewForChange(customer, sessionId, viewId);
    return this.prisma.$transaction(async (tx) => {
      const active = await tx.aiJob.count({
        where: { viewId, status: { in: ['QUEUED', 'RUNNING'] } },
      });
      if (active) throw new ConflictException('A new image for this view is being created');

      const { count } = await tx.productView.updateMany({
        where: { id: viewId, status: 'READY' },
        data: { status: 'APPROVED' },
      });
      if (!count) throw new ConflictException('This view has no image to approve');
      return tx.productView.findUniqueOrThrow({ where: { id: viewId } });
    });
  }

  async lock(customer: AuthUser, sessionId: string) {
    await this.changeableSession(customer, sessionId);

    return this.prisma.$transaction(async (tx) => {
      await lockSession(tx, sessionId);
      const active = await tx.aiJob.count({
        where: { sessionId, status: { in: ['QUEUED', 'RUNNING'] } },
      });
      if (active) throw new ConflictException('An image is still being created');

      const withDesigner = await tx.task.count({
        where: { sessionId, targetViewId: { not: null }, status: { in: [...OPEN_TASK_STATUSES] } },
      });
      if (withDesigner) throw new ConflictException({ code: 'view-with-designer' });

      const current = await tx.designSession.findUniqueOrThrow({ where: { id: sessionId } });
      const order = (current.specSnapshot as unknown as SpecSnapshot).kitOrder;
      if (order && !order.ready) throw new ConflictException('Incomplete team roster');
      const approved = await tx.productView.count({
        where: { sessionId, type: { in: [...REQUIRED_VIEWS] }, status: 'APPROVED' },
      });
      if (approved < REQUIRED_VIEWS.length) {
        throw new ConflictException('All required views must be approved');
      }

      const { count } = await tx.designSession.updateMany({
        where: { id: sessionId, status: 'VIEWS' },
        data: { status: 'LOCKED' },
      });
      if (!count) throw new ConflictException('This product is already locked');

      return tx.lockedProduct.create({ data: { sessionId } });
    });
  }

  /** The customer who owns it, or an admin. */
  async getLocked(user: AuthUser, id: string) {
    const locked = await this.handover(id);
    if (locked.customerId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException();
    }
    return locked;
  }

  /**
   * Everything Person 1 needs, in one format for both branches.
   * No access check: callers check it first, as orders do for production.
   */
  async handover(id: string) {
    const locked = await this.prisma.lockedProduct.findUnique({
      where: { id },
      include: {
        session: {
          include: {
            views: {
              where: { status: 'APPROVED' },
              orderBy: [{ type: 'asc' }, { position: 'asc' }],
              include: { version: true },
            },
          },
        },
      },
    });
    if (!locked) throw new NotFoundException();

    const { session } = locked;
    const specs = session.specSnapshot as unknown as SpecSnapshot;
    const answers = session.answers as unknown as Answers;
    const uploads = uploadedFileIds(QUESTION_SETS[specs.product.shirtType], answers);
    const front = session.views.find((view) => view.type === 'FRONT');

    return {
      id: locked.id,
      sessionId: session.id,
      customerId: session.customerId,
      lockedAt: locked.lockedAt,
      source: front?.version?.source,
      product: specs,
      answers,
      views: await Promise.all(
        session.views.map(async (view) => ({
          type: view.type,
          position: view.position,
          description: view.description,
          source: view.version!.source,
          fileId: view.version!.fileId,
          imageUrl: (await this.files.getLink(view.version!.fileId)).url,
        })),
      ),
      uploads: await Promise.all(
        uploads.map(async (fileId) => ({
          fileId,
          url: (await this.files.getLink(fileId)).url,
        })),
      ),
    };
  }

  /** The main image is approved already when the customer chose or agreed to it. */
  private async createViews(
    tx: Prisma.TransactionClient,
    sessionId: string,
    versionId: string,
    front: 'APPROVED' | 'READY' = 'APPROVED',
  ) {
    await tx.productView.create({
      data: { sessionId, type: 'FRONT', versionId, status: front },
    });
    return Promise.all(
      GENERATED_VIEWS.map((type) => tx.productView.create({ data: { sessionId, type } })),
    );
  }

  private async changeableSession(customer: AuthUser, sessionId: string) {
    const session = await this.sessions.getOwn(customer, sessionId);
    if (session.status !== 'VIEWS') throw new ConflictException('Views cannot be changed now');
    return session;
  }

  private async viewForChange(customer: AuthUser, sessionId: string, viewId: string) {
    const session = await this.changeableSession(customer, sessionId);
    const view = await this.prisma.productView.findFirst({ where: { id: viewId, sessionId } });
    if (!view) throw new NotFoundException('View not found');
    const withDesigner = await this.prisma.task.count({
      where: { targetViewId: viewId, status: { in: [...OPEN_TASK_STATUSES] } },
    });
    if (withDesigner) throw new ConflictException({ code: 'view-with-designer' });
    return { session, view };
  }

  /** Whether a designer made the whole shirt, and so said what the back shows. */
  private async hasDesignerBack(sessionId: string) {
    const front = await this.prisma.productView.findFirst({ where: { sessionId, type: 'FRONT' } });
    return !!front?.versionId && !!(await this.designerBack(sessionId, front.versionId));
  }

  /**
   * The views drawn from an earlier front than the one shown now. Each image names what it was
   * made from, so following that back to the first front it meets tells which front it shows.
   */
  async outdatedViews(sessionId: string) {
    const [views, versions, tasks] = await Promise.all([
      this.prisma.productView.findMany({ where: { sessionId } }),
      this.prisma.designVersion.findMany({
        where: { sessionId },
        select: { id: true, parentVersionId: true, aiJob: { select: { viewId: true } } },
      }),
      this.prisma.task.findMany({
        where: { sessionId, targetViewId: { not: null }, finalVersionId: { not: null } },
        select: { finalVersionId: true, referenceVersionId: true, targetViewId: true },
      }),
    ]);
    const front = views.find((view) => view.type === 'FRONT');
    const outdated = new Set<string>();
    if (!front?.versionId) return outdated;

    const byId = new Map(versions.map((version) => [version.id, version]));
    const taskOf = new Map(tasks.map((task) => [task.finalVersionId, task]));
    for (const view of views) {
      if (view.id === front.id) continue;
      let at = view.versionId;
      // Steps over this view's own images: its edits, and what a designer sent for it.
      while (at) {
        const task = taskOf.get(at);
        const madeFor = task?.targetViewId ?? byId.get(at)?.aiJob?.viewId;
        if (madeFor !== view.id) break;
        at = task ? task.referenceVersionId : (byId.get(at)?.parentVersionId ?? null);
      }
      if (at && at !== view.versionId && at !== front.versionId) outdated.add(view.id);
    }
    return outdated;
  }

  /** Saves what the back prints before its image is made. The team list reads it too. */
  private async saveBack<S extends { id: string; specSnapshot: unknown; answers: unknown }>(
    session: S,
    view: { id: string; type: string },
    back: BackInput,
  ) {
    if (view.type !== 'BACK') throw new BadRequestException('Only the back has back answers');
    if (await this.hasDesignerBack(session.id)) {
      throw new ConflictException({ code: 'designer-back' });
    }
    const answers = withBackAnswers(session, back);
    await this.checkTyped(typedBackAnswers(session, answers));
    await this.prisma.$transaction(async (tx) => {
      await lockSession(tx, session.id);
      const active = await tx.aiJob.count({
        where: { viewId: view.id, status: { in: ['QUEUED', 'RUNNING'] } },
      });
      if (active) throw new ConflictException('An image for this view is being created');
      const { count } = await tx.designSession.updateMany({
        where: { id: session.id, status: 'VIEWS' },
        data: { answers: answers as Prisma.InputJsonObject },
      });
      if (!count) throw new ConflictException('Views cannot be changed now');
    });
    return { ...session, answers };
  }

  /** What the customer typed goes to the AI only after the checker lets it through. */
  private async checkTyped(entries: PromptCheckEntry[]) {
    const verdict = await this.promptChecker.check(entries);
    if (!verdict.ok) throw promptRejected(verdict);
  }

  /** The back content of the task whose final is this front view, if it came from a designer. */
  private async designerBack(sessionId: string, frontVersionId: string) {
    const task = await this.prisma.task.findFirst({
      where: { sessionId, finalVersionId: frontVersionId, targetViewId: null },
    });
    return task ? { description: task.backDescription, fileId: task.backFileId } : undefined;
  }

  private async startJob(
    customer: { id: string },
    session: { id: string; answers: unknown },
    view: { id: string; type: string; description: string | null },
  ) {
    const front = await this.prisma.productView.findFirstOrThrow({
      where: { sessionId: session.id, type: 'FRONT' },
    });
    const answers = session.answers as Answers;
    const designerBack =
      view.type === 'BACK' ? await this.designerBack(session.id, front.versionId!) : undefined;
    const template = await this.templates.find(answers.template as string | undefined);
    if (view.type === 'FRONT') {
      // Only a custom kit's front waits for approval, so only it can be made again.
      if (template?.kitGroup !== 'custom') throw new ConflictException('The front is fixed');
      return this.jobs.enqueue({
        sessionId: session.id,
        customerId: customer.id,
        kind: 'VIEW',
        viewId: view.id,
        ...buildKitFrontPrompt(answers, template),
      });
    }
    const built =
      view.type === 'BACK'
        ? !designerBack && template?.kitGroup && this.templates.hasBackImage(template)
          ? buildKitBackPrompt(answers, template)
          : buildBackPrompt(answers, designerBack)
        : view.type === 'CLOSE_UP'
          ? buildCloseUpPrompt(answers)
          : buildExtraViewPrompt(view.description ?? '');

    return this.jobs.enqueue({
      sessionId: session.id,
      customerId: customer.id,
      kind: 'VIEW',
      viewId: view.id,
      parentVersionId: front.versionId!,
      ...built,
    });
  }
}

function isDailyLimit(error: unknown) {
  return error instanceof HttpException && error.getStatus() === HttpStatus.TOO_MANY_REQUESTS;
}
