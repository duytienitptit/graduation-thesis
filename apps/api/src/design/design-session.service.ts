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
import { AnswerError, Answers, cleanAnswers, missingRequired, uploadedFileIds } from './answers.js';
import { QUESTION_SETS } from './question-sets.js';
import { findTemplate } from './templates.js';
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
    const fromDesign = !colourId && product.shirtType !== 'PRINTED';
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

  /** Step 2: one row per shirt. It replaces the list and its price; it needs the 3 approved views. */
  async saveRoster(customer: AuthUser, id: string, raw: unknown) {
    const session = await this.getOwn(customer, id);
    const specs = session.specSnapshot as unknown as SpecSnapshot;
    const approved = await this.prisma.productView.count({
      where: { sessionId: id, type: { in: ['FRONT', 'BACK', 'CLOSE_UP'] }, status: 'APPROVED' },
    });
    if (session.status !== 'VIEWS' || approved !== 3) {
      throw new ConflictException('Approve the 3 views first');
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
      const template = findTemplate(templateId);
      if (!template) throw new BadRequestException({ code: 'unknown-template' });
      if (template.shirtType !== snapshot.product.shirtType) {
        throw new BadRequestException({ code: 'template-mismatch' });
      }
      answers = { template: template.id, ...template.defaults };
    }
    return this.prisma.designSession.create({
      data: {
        customerId: customer.id,
        specSnapshot: snapshot as unknown as Prisma.InputJsonObject,
        answers: answers as Prisma.InputJsonObject,
      },
    });
  }

  listOwn(customer: AuthUser) {
    return this.prisma.designSession.findMany({
      where: { customerId: customer.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async get(user: AuthUser, id: string) {
    const session = await this.prisma.designSession.findUnique({ where: { id } });
    if (!session) throw new NotFoundException();
    if (session.customerId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException();
    }
    return session;
  }

  /** Replaces the saved draft. It may be partial; submit checks that it is complete. */
  async saveAnswers(customer: AuthUser, id: string, raw: Record<string, unknown>) {
    const session = await this.getOwn(customer, id);
    const set = QUESTION_SETS[(session.specSnapshot as unknown as SpecSnapshot).product.shirtType];

    const { answers, errors } = cleanAnswers(set, raw);
    if (errors.length) throw invalidAnswers(errors);

    const fileIds = uploadedFileIds(set, answers);
    if (fileIds.length && !(await this.files.ownsReadyFiles(customer, fileIds))) {
      throw new BadRequestException('Uploaded image not found');
    }

    await this.updateWhileAnswering(id, { answers });
    return this.getOwn(customer, id);
  }

  async submitAnswers(customer: AuthUser, id: string) {
    const session = await this.getOwn(customer, id);
    const set = QUESTION_SETS[(session.specSnapshot as unknown as SpecSnapshot).product.shirtType];

    const errors = missingRequired(set, session.answers as unknown as Answers);
    if (errors.length) throw invalidAnswers(errors);

    await this.updateWhileAnswering(id, { status: 'ANSWERED' });
    return this.getOwn(customer, id);
  }

  async getOwn(customer: AuthUser, id: string) {
    const session = await this.prisma.designSession.findUnique({ where: { id } });
    if (!session) throw new NotFoundException();
    if (session.customerId !== customer.id) throw new ForbiddenException();
    return session;
  }

  /** The status check is part of the update, so a late save cannot change submitted answers. */
  private async updateWhileAnswering(id: string, data: Prisma.DesignSessionUpdateManyMutationInput) {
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

function invalidAnswers(errors: AnswerError[]) {
  return new BadRequestException({ message: 'Invalid answers', errors });
}
