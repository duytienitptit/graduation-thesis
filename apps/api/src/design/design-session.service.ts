import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { Role } from '../generated/prisma/enums.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import {
  CatalogOption,
  CatalogPort,
  ChosenSpecs,
  ColourOption,
  Quote,
  ShirtType,
} from '../integrations/catalog/catalog.port.js';
import { chooseOptions, quote, rosterQuote } from '../integrations/catalog/pricing.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PromptChecker, promptRejected } from '../ai/prompt-checker.js';
import {
  Answers,
  cleanAnswers,
  missingRequired,
  typedAnswers,
  uploadedFileIds,
} from './answers.js';
import { invalidAnswers } from './back-answers.js';
import { QUESTION_SETS } from './question-sets.js';
import { allViewsApproved } from './required-views.js';
import { NO_TEMPLATE } from './templates.js';
import { TemplatesService } from './templates.service.js';
import { cleanRoster, sizeSummary, type Member } from './roster.js';

export type { ChosenSpecs };

export interface SpecSnapshot {
  product: { id: string; name: string; shirtType: ShirtType };
  colour: ColourOption;
  material: CatalogOption;
  size: string;
  quantity: number;
  /** The price shown when the session began. Sessions from before prices have none. */
  quote?: Quote;
  /** Older Studio drafts without colour selection take their palette from the design. */
  colourFromDesign?: boolean;
  /** The order list from step 2. Older drafts also kept the roster chat's last reply. */
  kitOrder?: { members: Member[]; ready: boolean; revision: number; reply?: string };
}

/** The colour name of a team kit whose colours come from its design; screens print it as is. */
export const DESIGN_COLOUR = 'Theo thiết kế';

@Injectable()
export class DesignSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogPort,
    private readonly files: FilesPort,
    private readonly templates: TemplatesService,
    private readonly promptChecker: PromptChecker,
  ) {}

  /** With a template, its answers fill the draft, so the customer only changes what they want. */
  async create(customer: AuthUser, specs: ChosenSpecs, templateId?: string) {
    const snapshot = await this.snapshot(specs);
    return this.createDraft(customer, snapshot, templateId);
  }

  /**
   * A draft for the studio. Size and quantity come later, in the order list (step 2).
   * A team kit has no colour step: its colours come from the design (template, description or
   * reference image). The draft keeps a catalog colour for pricing, named for what it is.
   */
  async startDraft(customer: AuthUser, productId: string, colourId?: string, templateId?: string) {
    const product = await this.catalog.getProduct(productId);
    const material = product?.materials[0];
    if (!product?.active || !material) throw new BadRequestException('Unknown product');
    const printed = product.shirtType === 'PRINTED';
    // Without a pick, a print from the gallery is on the shirt its picture shows.
    if (printed && templateId && !colourId) {
      colourId = (await this.templates.find(templateId))?.colour ?? undefined;
    }
    const fromDesign = !colourId && !printed;
    const colour = colourId ? product.colours.find((c) => c.id === colourId) : product.colours[0];
    if (!colour || (!colourId && !fromDesign)) throw new BadRequestException('Unknown colour');
    return this.createDraft(
      customer,
      {
        product: { id: product.id, name: product.name, shirtType: product.shirtType },
        colour: { id: colour.id, name: fromDesign ? DESIGN_COLOUR : colour.name, hex: colour.hex },
        material: { id: material.id, name: material.name },
        size: '',
        quantity: 0,
        ...(fromDesign ? { colourFromDesign: true } : {}),
        kitOrder: { members: [], ready: false, revision: 0 },
      },
      templateId,
    );
  }

  /** Step 2: one row per shirt. It replaces the list and its price; it needs the approved views. */
  async saveRoster(customer: AuthUser, id: string, raw: unknown) {
    const session = await this.getOwn(customer, id);
    const specs = session.specSnapshot as unknown as SpecSnapshot;
    if (session.status !== 'VIEWS' || !(await allViewsApproved(this.prisma, id))) {
      throw new ConflictException('Approve the views first');
    }
    const product = await this.catalog.getProduct(specs.product.id);
    if (!product?.active) throw new BadRequestException('Unknown product');
    const answers = session.answers as unknown as Answers;
    const sizes = product.sizes.map((size) => size.id);
    const members = cleanRoster(raw, {
      sizes,
      team: specs.product.shirtType !== 'PRINTED',
      printNames: !!answers.sample_name,
      printNumbers: !!answers.sample_number,
    });
    if (!members) throw new BadRequestException({ code: 'invalid-roster' });

    const next: SpecSnapshot = {
      ...specs,
      quantity: members.length,
      size: sizeSummary(members, sizes),
      kitOrder: { members, ready: true, revision: (specs.kitOrder?.revision ?? 0) + 1 },
    };
    next.quote = rosterQuote(product, next, members);
    const { count } = await this.prisma.designSession.updateMany({
      where: { id, status: 'VIEWS' },
      data: { specSnapshot: next as unknown as Prisma.InputJsonObject },
    });
    if (!count) throw new ConflictException('This product is already locked');
    return next;
  }

  private async createDraft(customer: AuthUser, snapshot: SpecSnapshot, templateId?: string) {
    let answers: Answers = {};
    if (templateId) {
      const template = await this.templates.find(templateId);
      // A hidden template has left the gallery, so no new draft starts from it.
      if (!template?.active) throw new BadRequestException({ code: 'unknown-template' });
      if (template.shirtType !== snapshot.product.shirtType) {
        throw new BadRequestException({ code: 'template-mismatch' });
      }
      answers = { template: template.id, ...(template.defaults as Answers) };
    }
    return this.prisma.designSession.create({
      data: {
        customerId: customer.id,
        specSnapshot: snapshot as unknown as Prisma.InputJsonObject,
        answers: answers as Prisma.InputJsonObject,
      },
    });
  }

  /**
   * The customer's sessions, newest first, each with a picture (the front view, else the newest
   * image, else none) and `changedAt`, the later of the session's own change and its newest image.
   */
  async listOwn(customer: AuthUser) {
    const sessions = await this.prisma.designSession.findMany({
      where: { customerId: customer.id, hiddenAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        versions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { fileId: true, createdAt: true },
        },
        views: {
          where: { type: 'FRONT', versionId: { not: null } },
          take: 1,
          select: { version: { select: { fileId: true } } },
        },
      },
    });
    return Promise.all(
      sessions.map(async ({ versions, views, ...session }) => {
        const newest = versions[0];
        const fileId = views[0]?.version?.fileId ?? newest?.fileId;
        return {
          ...session,
          imageUrl: fileId ? (await this.files.getLink(fileId)).url : null,
          changedAt:
            newest && newest.createdAt > session.updatedAt ? newest.createdAt : session.updatedAt,
        };
      }),
    );
  }

  async get(user: AuthUser, id: string) {
    const session = await this.prisma.designSession.findUnique({ where: { id } });
    if (!session) throw new NotFoundException();
    if (session.customerId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException();
    }
    if (session.hiddenAt && user.role !== Role.ADMIN) throw new NotFoundException();
    return session;
  }

  /**
   * "Xóa bản nháp": hides a draft from its customer. Only a draft that is not locked (so it has no
   * order) and has no task waiting or in progress can go. The row stays for AI use and history.
   */
  async hide(customer: AuthUser, id: string) {
    await this.getOwn(customer, id);
    const { count } = await this.prisma.designSession.updateMany({
      where: {
        id,
        hiddenAt: null,
        status: { notIn: ['LOCKED', 'DESIGNER'] },
        locked: { is: null },
        tasks: { none: { status: { in: ['WAITING', 'ASSIGNED'] } } },
      },
      data: { hiddenAt: new Date() },
    });
    if (!count)
      throw new ConflictException({
        code: 'not-removable',
        message: 'This draft cannot be removed',
      });
  }

  /** Replaces the saved draft. It may be partial; submit checks that it is complete. */
  async saveAnswers(customer: AuthUser, id: string, raw: Record<string, unknown>) {
    const session = await this.getOwn(customer, id);
    const set = QUESTION_SETS[(session.specSnapshot as unknown as SpecSnapshot).product.shirtType];

    const { answers, errors } = cleanAnswers(set, raw);
    if (errors.length) throw invalidAnswers(errors);
    await this.checkTemplate(session, answers);

    const fileIds = uploadedFileIds(set, answers);
    if (fileIds.length && !(await this.files.ownsReadyFiles(customer, fileIds))) {
      throw new BadRequestException('Uploaded image not found');
    }

    await this.updateWhileAnswering(id, { answers });
    return this.getOwn(customer, id);
  }

  /**
   * A new template must be shown in the gallery and fit the shirt. The draft's own template
   * stays valid after a manager hides it, so the customer can still save other answers.
   */
  private async checkTemplate(
    session: { specSnapshot: unknown; answers: unknown },
    answers: Answers,
  ) {
    const id = answers.template;
    if (typeof id !== 'string' || id === NO_TEMPLATE) return;
    const template = await this.templates.find(id);
    const kept = (session.answers as Answers).template === id;
    const shirtType = (session.specSnapshot as SpecSnapshot).product.shirtType;
    if (!template || (!template.active && !kept) || template.shirtType !== shirtType) {
      throw invalidAnswers([{ questionId: 'template', code: 'invalid' }]);
    }
  }

  /**
   * What the customer typed is checked here, while the answers can still change: a refused text
   * points at its question, so the customer fixes that answer and sends again.
   */
  async submitAnswers(customer: AuthUser, id: string) {
    const session = await this.getOwn(customer, id);
    const set = QUESTION_SETS[(session.specSnapshot as unknown as SpecSnapshot).product.shirtType];
    const answers = session.answers as unknown as Answers;

    const errors = missingRequired(set, answers);
    if (errors.length) throw invalidAnswers(errors);
    if (session.status !== 'ANSWERING') {
      throw new ConflictException('Answers have already been submitted');
    }

    const verdict = await this.promptChecker.check(typedAnswers(set, answers));
    if (!verdict.ok) throw promptRejected(verdict);

    await this.updateWhileAnswering(id, { status: 'ANSWERED' });
    return this.getOwn(customer, id);
  }

  async getOwn(customer: AuthUser, id: string) {
    const session = await this.prisma.designSession.findUnique({ where: { id } });
    if (!session) throw new NotFoundException();
    if (session.customerId !== customer.id) throw new ForbiddenException();
    if (session.hiddenAt) throw new NotFoundException();
    return session;
  }

  /** The status check is part of the update, so a late save cannot change submitted answers. */
  private async updateWhileAnswering(
    id: string,
    data: Prisma.DesignSessionUpdateManyMutationInput,
  ) {
    const { count } = await this.prisma.designSession.updateMany({
      where: { id, status: 'ANSWERING' },
      data,
    });
    if (!count) throw new ConflictException('Answers have already been submitted');
  }

  /** A copy of the chosen specs and their price, so later catalog changes never alter a session. */
  private async snapshot(specs: ChosenSpecs): Promise<SpecSnapshot> {
    const chosen = chooseOptions(await this.catalog.getProduct(specs.productId), specs);
    const { product, colour, material, size } = chosen;
    return {
      product: { id: product.id, name: product.name, shirtType: product.shirtType },
      colour: { id: colour.id, name: colour.name, hex: colour.hex },
      material: { id: material.id, name: material.name },
      size: size.id,
      quantity: specs.quantity,
      quote: quote(product, chosen, specs.quantity),
    };
  }
}
