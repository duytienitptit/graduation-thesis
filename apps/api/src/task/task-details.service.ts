import { Injectable } from '@nestjs/common';
import { answerList, Answers, uploadedFileIds } from '../design/answers.js';
import { TemplatesService } from '../design/templates.service.js';
import type { SpecSnapshot } from '../design/design-session.service.js';
import { QUESTION_SETS } from '../design/question-sets.js';
import type { Prisma } from '../generated/prisma/client.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DesignersService } from './designers.service.js';
import { TaskAccessService } from './task-access.service.js';
import { TasksService } from './tasks.service.js';

/** What the designer area and the chat show about a task. */
const VIEW_LABELS: Record<string, string> = {
  FRONT: 'mặt trước',
  BACK: 'mặt sau',
  CLOSE_UP: 'ảnh cận logo hoặc hình in',
  EXTRA: 'góc thêm',
};

/** The view a view task is about, in the words the customer saw. */
export function viewLabel(view: { type: string; description: string | null }) {
  return view.type === 'EXTRA' && view.description
    ? view.description
    : (VIEW_LABELS[view.type] ?? view.type);
}

/** The newest message of a task, for the inbox lists. */
const LAST_MESSAGE = {
  orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  take: 1,
  select: { text: true, createdAt: true, kind: true, senderId: true },
} satisfies Prisma.Task$messagesArgs;

const previewOf = (last: { text: string | null; kind: string } | undefined, requirement: string) =>
  last
    ? last.text ||
      (last.kind === 'SAMPLE' ? 'Ảnh mẫu' : last.kind === 'FINAL' ? 'Bản cuối' : 'Tệp đính kèm')
    : requirement;

const templateIdOf = (session: { answers: unknown }) =>
  String((session.answers as Answers | null)?.template ?? '');

@Injectable()
export class TaskDetailsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly designers: DesignersService,
    private readonly access: TaskAccessService,
    private readonly files: FilesPort,
    private readonly templates: TemplatesService,
    private readonly tasks: TasksService,
  ) {}

  /** One thread per request, including completed designs and individual views. */
  async listForCustomer(user: AuthUser) {
    const rows = await this.prisma.task.findMany({
      where: { customerId: user.id, session: { hiddenAt: null } },
      select: {
        id: true,
        sessionId: true,
        status: true,
        createdAt: true,
        requirement: true,
        customerInboxHiddenAt: true,
        noTakerNoticeAt: true,
        session: { select: { answers: true, specSnapshot: true } },
        designer: { select: { user: { select: { name: true } } } },
        targetView: { select: { type: true, description: true } },
        messages: LAST_MESSAGE,
        _count: { select: { messages: { where: { senderId: { not: user.id }, seenAt: null } } } },
      },
    });
    const tasks = rows.filter(
      ({ customerInboxHiddenAt, messages }) =>
        !customerInboxHiddenAt || (messages[0] && messages[0].createdAt > customerInboxHiddenAt),
    );
    const cards = await this.templateCards(tasks);
    const waiting = tasks.some((task) => task.status === 'WAITING');
    const waitReason = waiting ? await this.tasks.waitReason() : null;
    return tasks
      .map((task) => {
        const last = task.messages[0];
        const templateId = templateIdOf(task.session);
        const card = cards.get(templateId);
        const spec = task.session.specSnapshot as unknown as SpecSnapshot;
        return {
          id: task.id,
          sessionId: task.sessionId,
          status: task.status,
          waitReason: task.status === 'WAITING' ? waitReason : null,
          noTakerNotice: task.status === 'WAITING' && task.noTakerNoticeAt !== null,
          designerName: task.designer?.user.name ?? null,
          templateId,
          title: card?.name ?? spec.product.name,
          image: card?.image ?? null,
          view: task.targetView ? viewLabel(task.targetView) : null,
          preview: previewOf(last, task.requirement),
          own: !last || last.senderId === user.id,
          updatedAt: last?.createdAt ?? task.createdAt,
          unread: task._count.messages,
        };
      })
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  async listForDesigner(user: AuthUser) {
    const designer = await this.designers.getByUser(user.id);
    const tasks = await this.prisma.task.findMany({
      where: { designerId: designer.id },
      orderBy: { assignedAt: 'desc' },
      include: {
        session: true,
        customer: { select: { name: true } },
        targetView: true,
        messages: LAST_MESSAGE,
        _count: { select: { messages: { where: { senderId: { not: user.id }, seenAt: null } } } },
      },
    });

    const cards = await this.templateCards(tasks);
    const rows = tasks
      .map((task) => {
        const last = task.messages[0];
        const productName = (task.session.specSnapshot as unknown as SpecSnapshot).product.name;
        const card = cards.get(templateIdOf(task.session));
        return {
          id: task.id,
          status: task.status,
          requirement: task.requirement,
          productName,
          title: card?.name ?? productName,
          image: card?.image ?? null,
          customerName: task.customer.name,
          assignedAt: task.assignedAt,
          doneAt: task.doneAt,
          closedAt: task.closedAt,
          viewLabel: task.targetView ? viewLabel(task.targetView) : null,
          preview: previewOf(last, task.requirement),
          own: last?.senderId === user.id,
          updatedAt: last?.createdAt ?? task.assignedAt ?? task.createdAt,
          unread: task._count.messages,
        };
      })
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    return {
      current: rows.filter((row) => row.status === 'ASSIGNED'),
      waiting: await this.waiting(),
      past: rows.filter((row) => row.status === 'DONE' || row.status === 'CLOSED'),
    };
  }

  /**
   * Every task nobody has taken yet, newest first, for taking on the web. Shown to every
   * designer, also out of hours and while paused; the take itself refuses a paused designer.
   */
  private async waiting() {
    const tasks = await this.prisma.task.findMany({
      where: { status: 'WAITING' },
      orderBy: { queuedAt: 'desc' },
      take: 50,
      include: {
        session: true,
        customer: { select: { name: true } },
        targetView: true,
        referenceVersion: { select: { fileId: true } },
        // Only the opening design, never later files or private chat history.
        messages: {
          where: { kind: 'TEXT', versionId: { not: null } },
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: { version: { select: { fileId: true } } },
        },
      },
    });
    return Promise.all(
      tasks.map(async (task) => {
        const specs = task.session.specSnapshot as unknown as SpecSnapshot;
        const template = task.referenceVersion
          ? null
          : await this.chosenTemplate(task.session.answers);
        const attachment = task.messages[0]?.version ?? task.referenceVersion;
        return {
          id: task.id,
          requirement: task.requirement,
          productName: specs.product.name,
          colourName: specs.colour.name,
          customerName: task.customer.name,
          viewLabel: task.targetView ? viewLabel(task.targetView) : null,
          queuedAt: task.queuedAt,
          imageUrl: attachment ? (await this.files.getLink(attachment.fileId)).url : null,
          templateImage: template?.image ?? null,
          templateBackImage: template?.backImage ?? null,
        };
      }),
    );
  }

  /** The templates these tasks started from, by id. */
  private async templateCards(tasks: { session: { answers: unknown } }[]) {
    const ids = [...new Set(tasks.map(({ session }) => templateIdOf(session)).filter(Boolean))];
    const templates = await this.prisma.designTemplate.findMany({ where: { id: { in: ids } } });
    return new Map(templates.map((t) => [t.id, this.templates.card(t)]));
  }

  /** The template the customer picked: its name, and the address of its picture on this API. */
  private async chosenTemplate(answers: unknown) {
    const { template } = (answers ?? {}) as Answers;
    const found = await this.templates.find(String(template ?? ''));
    if (!found) return null;
    const { name, image, backImage } = this.templates.card(found);
    return { name, image, backImage };
  }

  async detail(user: AuthUser, taskId: string) {
    const { side } = await this.access.open(user, taskId);
    const task = await this.prisma.task.findUniqueOrThrow({
      where: { id: taskId },
      include: {
        session: true,
        customer: { select: { name: true } },
        designer: { include: { user: { select: { name: true } } } },
        referenceVersion: { select: { fileId: true } },
        finalVersion: { select: { fileId: true } },
        targetView: true,
      },
    });

    const specs = task.session.specSnapshot as unknown as SpecSnapshot;
    const answers = task.session.answers as unknown as Answers;
    const set = QUESTION_SETS[specs.product.shirtType];
    const link = async (fileId: string) => (await this.files.getLink(fileId)).url;
    const template = await this.chosenTemplate(answers);

    return {
      id: task.id,
      side,
      status: task.status,
      sessionId: task.sessionId,
      requirement: task.requirement,
      customerName: task.customer.name,
      designerName: task.designer?.user.name ?? null,
      assignedAt: task.assignedAt,
      doneAt: task.doneAt,
      closedAt: task.closedAt,
      cancelledAt: task.cancelledAt,
      closeReason: task.closeReason,
      cancelReason: task.cancelReason,
      silenceAlertAt: task.silenceAlertAt,
      targetView: task.targetView
        ? { type: task.targetView.type, label: viewLabel(task.targetView) }
        : null,
      product: {
        name: specs.product.name,
        shirtType: specs.product.shirtType,
        colour: specs.colour.name,
        material: specs.material.name,
        size: specs.size,
        quantity: specs.quantity,
      },
      // Null when the customer came before any AI image; the template's picture stands in.
      referenceImageUrl: task.referenceVersion ? await link(task.referenceVersion.fileId) : null,
      templateImage: template?.image ?? null,
      templateBackImage: template?.backImage ?? null,
      answers: answerList(set, answers, template?.name),
      uploads: await Promise.all(uploadedFileIds(set, answers).map(link)),
      agreedVersionId: task.agreedVersionId,
      agreedAt: task.agreedAt,
      finalVersionId: task.finalVersionId,
      finalImageUrl: task.finalVersion ? await link(task.finalVersion.fileId) : null,
      backDescription: task.backDescription,
      backImageUrl: task.backFileId ? await link(task.backFileId) : null,
    };
  }
}
