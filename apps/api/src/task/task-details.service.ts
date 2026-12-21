import { Injectable } from '@nestjs/common';
import { answerList, Answers, uploadedFileIds } from '../design/answers.js';
import { TemplatesService } from '../design/templates.service.js';
import type { SpecSnapshot } from '../design/design-session.service.js';
import { QUESTION_SETS } from '../design/question-sets.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DesignersService } from './designers.service.js';
import { TaskAccessService } from './task-access.service.js';

/** What the designer area and the chat show about a task. */
const VIEW_LABELS: Record<string, string> = {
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

@Injectable()
export class TaskDetailsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly designers: DesignersService,
    private readonly access: TaskAccessService,
    private readonly files: FilesPort,
    private readonly templates: TemplatesService,
  ) {}

  async listForDesigner(user: AuthUser) {
    const designer = await this.designers.getByUser(user.id);
    const tasks = await this.prisma.task.findMany({
      where: { designerId: designer.id },
      orderBy: { assignedAt: 'desc' },
      include: { session: true, customer: { select: { name: true } }, targetView: true },
    });

    const rows = tasks.map((task) => ({
      id: task.id,
      status: task.status,
      requirement: task.requirement,
      productName: (task.session.specSnapshot as unknown as SpecSnapshot).product.name,
      customerName: task.customer.name,
      assignedAt: task.assignedAt,
      doneAt: task.doneAt,
      closedAt: task.closedAt,
      viewLabel: task.targetView ? viewLabel(task.targetView) : null,
    }));
    return {
      current: rows.find((row) => row.status === 'ASSIGNED') ?? null,
      waiting: await this.waiting(),
      past: rows.filter((row) => row.status === 'DONE' || row.status === 'CLOSED'),
    };
  }

  /**
   * Every task nobody has taken yet, oldest first, for taking on the web. Shown to every designer, also out of hours and while busy or paused; the
   * take itself checks that the designer is Free.
   */
  private async waiting() {
    const tasks = await this.prisma.task.findMany({
      where: { status: 'WAITING' },
      orderBy: { queuedAt: 'asc' },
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
