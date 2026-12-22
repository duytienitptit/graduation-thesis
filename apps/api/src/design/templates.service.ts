import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { KIT_COLOURS, PRINTED_COLOURS, standardZones, type KitInk } from '@shirt-design/shared';
import { ShirtType } from '../generated/prisma/enums.js';
import { FilesPort, StoredImage } from '../integrations/files/files.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { audit } from '../common/audit.js';
import { Prisma } from '../generated/prisma/client.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { Answers, cleanAnswers, uploadedFileIds } from './answers.js';
import { QUESTION_SETS } from './question-sets.js';
import { USUAL_DEFAULTS } from './template-defaults.js';
import { toTemplateWebp } from './template-image.js';
import { NewTemplateDto, TemplateChangesDto } from './templates-admin.dto.js';
import {
  adminTemplateCard,
  bundledBackPath,
  bundledImagePath,
  DesignTemplate,
  NO_TEMPLATE,
  templateCard,
  TemplateImages,
  TemplateSide,
} from './templates.js';

export interface TemplateFilter {
  shirtType?: ShirtType;
  occasion?: string;
}

/** The pictures a manager sends with a new template; only team kits use the back. */
export interface TemplateUploads {
  front?: Buffer;
  back?: Buffer;
}

/** "none" takes the live preview off: the picture is not a blank base in the standard frame. */
const zonesFor = (ink: KitInk | 'none') =>
  ink === 'none' ? Prisma.DbNull : (standardZones(ink) as unknown as Prisma.InputJsonObject);

/** The AI copies the lettering of a grouped kit's back, so the kit never goes without one. */
const backRequired = () =>
  new BadRequestException({
    code: 'back-required',
    message: 'A kit in a group needs a picture of its back',
  });

/** Gallery templates, kept in the database so managers can change them. */
@Injectable()
export class TemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesPort,
  ) {}

  /** The gallery: shown templates only, in the managers' order. */
  async gallery(filter: TemplateFilter = {}) {
    const templates = await this.prisma.designTemplate.findMany({
      where: {
        active: true,
        ...(filter.shirtType && { shirtType: filter.shirtType }),
        ...(filter.occasion && { occasions: { has: filter.occasion } }),
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return templates.map((template) => this.card(template));
  }

  /** Any template, hidden ones too, so drafts made from one keep working. */
  find(id: string | undefined | null): Promise<DesignTemplate | null> {
    if (!id || id === NO_TEMPLATE) return Promise.resolve(null);
    return this.prisma.designTemplate.findUnique({ where: { id } });
  }

  /** What the gallery shows of one template. */
  card(template: DesignTemplate) {
    return templateCard(template, this.images(template));
  }

  private images(template: DesignTemplate): TemplateImages {
    return { front: this.hasImage(template), back: this.hasBackImage(template) };
  }

  /** The back that ships with the API belongs to the front that does: a new front hides it. */
  hasBackImage(template: DesignTemplate) {
    if (template.backImageFileId) return true;
    if (template.imageFileId) return false;
    const path = bundledBackPath(template.id);
    return !!path && existsSync(path);
  }

  hasImage(template: DesignTemplate) {
    if (template.imageFileId) return true;
    const path = bundledImagePath(template.id);
    return !!path && existsSync(path);
  }

  /** For managers: hidden templates too, in gallery order. */
  async listAll(filter: { shirtType?: ShirtType } = {}) {
    const templates = await this.prisma.designTemplate.findMany({
      where: filter.shirtType ? { shirtType: filter.shirtType } : {},
      orderBy: [{ shirtType: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return templates.map((template) => adminTemplateCard(template, this.images(template)));
  }

  /** A new template needs a picture; without `sortOrder` it goes last in its shirt type. */
  async create(admin: AuthUser, input: NewTemplateDto, { front, back }: TemplateUploads) {
    if (!front)
      throw new BadRequestException({
        code: 'image-required',
        message: 'A template needs an image',
      });
    if (input.shirtType === 'PRINTED' && !input.colour) {
      throw new BadRequestException({
        code: 'colour-required',
        message: 'A print needs the colour of its shirt',
      });
    }
    const defaults = this.checkDefaults(
      input.shirtType,
      input.defaults ?? USUAL_DEFAULTS[input.shirtType],
    );
    const kit = this.checkKitFields(input.shirtType, input, back);
    if (kit.kitGroup && !back) throw backRequired();
    const imageFileId = await this.storeImage(admin, front);
    const backImageFileId = back ? await this.storeImage(admin, back) : null;
    const last = await this.prisma.designTemplate.findFirst({
      where: { shirtType: input.shirtType },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    const data = {
      shirtType: input.shirtType,
      name: input.name.trim(),
      detail: input.detail?.trim() ?? '',
      occasions: [...new Set(input.occasions)],
      style: input.style,
      promptHint: input.promptHint.trim(),
      defaults: defaults as Prisma.InputJsonObject,
      sortOrder: input.sortOrder ?? (last ? last.sortOrder + 10 : 0),
      active: input.active ?? true,
      imageFileId,
      backImageFileId,
      ...kit,
    };
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.designTemplate.create({ data });
      await audit(tx, admin.id, 'TEMPLATE_CREATED', row.id, data);
      return row;
    });
    return adminTemplateCard(created, this.images(created));
  }

  /** Any of the fields, or `active` alone to hide or show it. The shirt type never changes. */
  async update(admin: AuthUser, id: string, input: TemplateChangesDto) {
    const template = await this.prisma.designTemplate.findUnique({ where: { id } });
    if (!template) throw new NotFoundException();
    const kit = this.checkKitFields(template.shirtType, input);
    if (kit.kitGroup && !this.hasBackImage(template)) throw backRequired();
    const data: Prisma.DesignTemplateUpdateInput = {
      ...(input.name !== undefined && { name: input.name.trim() }),
      ...(input.detail !== undefined && { detail: input.detail.trim() }),
      ...(input.occasions !== undefined && { occasions: [...new Set(input.occasions)] }),
      ...(input.style !== undefined && { style: input.style }),
      ...(input.promptHint !== undefined && { promptHint: input.promptHint.trim() }),
      ...(input.defaults !== undefined && {
        defaults: this.checkDefaults(template.shirtType, input.defaults) as Prisma.InputJsonObject,
      }),
      ...(input.sortOrder !== undefined && { sortOrder: input.sortOrder }),
      ...(input.active !== undefined && { active: input.active }),
      ...kit,
    };
    if (!Object.keys(data).length) {
      throw new BadRequestException({
        code: 'nothing-to-change',
        message: 'Send at least one field',
      });
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.designTemplate.update({ where: { id }, data });
      await audit(tx, admin.id, 'TEMPLATE_UPDATED', id, data);
      return row;
    });
    return adminTemplateCard(updated, this.images(updated));
  }

  /** A new picture. The old file stays, since AI jobs may still name the template. */
  async replaceImage(
    admin: AuthUser,
    id: string,
    image: Buffer | undefined,
    side: TemplateSide = 'front',
  ) {
    if (!image) throw new BadRequestException({ code: 'image-required', message: 'Send an image' });
    const template = await this.prisma.designTemplate.findUnique({
      where: { id },
      select: { shirtType: true, kitGroup: true, backImageFileId: true },
    });
    if (!template) throw new NotFoundException();
    if (side === 'back') this.checkKitFields(template.shirtType, {}, image);
    // A new front hides the back that ships with the API, so the new back must be there first.
    else if (template.kitGroup && !template.backImageFileId) throw backRequired();
    const fileId = await this.storeImage(admin, image);
    const data = side === 'back' ? { backImageFileId: fileId } : { imageFileId: fileId };
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.designTemplate.update({ where: { id }, data });
      await audit(tx, admin.id, 'TEMPLATE_UPDATED', id, data);
      return row;
    });
    return adminTemplateCard(updated, this.images(updated));
  }

  /**
   * Cut, sleeve, back picture and live preview belong to team kits only, and the group to football
   * kits. Both kinds of shirt have a colour, each from its own list. The pictures of a grouped kit
   * carry their own sample text, so its live preview is always off.
   */
  private checkKitFields(shirtType: ShirtType, input: TemplateChangesDto, back?: Buffer) {
    const { colour, cut, sleeve, kitGroup, previewInk } = input;
    const sent = [cut, sleeve, previewInk, back].some((value) => value !== undefined);
    if (sent && shirtType === 'PRINTED') {
      throw new BadRequestException({
        code: 'kit-fields-only',
        message: 'Only team kits have a cut, a sleeve and a back picture',
      });
    }
    if (kitGroup !== undefined && shirtType !== 'FOOTBALL') {
      throw new BadRequestException({
        code: 'football-only',
        message: 'Only football kits have a group',
      });
    }
    const grouped = kitGroup !== undefined && kitGroup !== 'none';
    const colours: readonly string[] =
      shirtType === 'PRINTED' ? PRINTED_COLOURS.map((item) => item.id) : KIT_COLOURS;
    if (colour !== undefined && !colours.includes(colour)) {
      throw new BadRequestException({
        code: 'unknown-colour',
        message: 'This shirt type does not have that colour',
      });
    }
    return {
      ...(colour !== undefined && { colour }),
      ...(cut !== undefined && { cut }),
      ...(sleeve !== undefined && { sleeve }),
      ...(kitGroup !== undefined && { kitGroup: grouped ? kitGroup : null }),
      ...(grouped
        ? { zones: zonesFor('none') }
        : previewInk !== undefined && { zones: zonesFor(previewInk) }),
    };
  }

  private async storeImage(admin: AuthUser, image: Buffer) {
    const data = await toTemplateWebp(image);
    return this.files.saveImage(admin.id, { mimeType: 'image/webp', data }, 'REFERENCE');
  }

  /**
   * Template answers must be answers a customer could give: known questions and values, no
   * uploaded files (they would belong to the manager), and no template of their own.
   */
  private checkDefaults(shirtType: ShirtType, raw: Record<string, unknown>): Answers {
    const set = QUESTION_SETS[shirtType];
    const { template: _, ...rest } = raw;
    const { answers, errors } = cleanAnswers(set, rest);
    if (errors.length || uploadedFileIds(set, answers).length) {
      throw new BadRequestException({
        code: 'invalid-defaults',
        message: 'Invalid template answers',
        errors,
      });
    }
    return answers;
  }

  /** The back of a kit, for the gallery and the kit page. */
  async readBackImage(template: DesignTemplate): Promise<StoredImage> {
    if (template.backImageFileId) return this.files.readImage(template.backImageFileId);
    const path = this.hasBackImage(template) && bundledBackPath(template.id);
    if (!path) throw new Error(`Template ${template.id} has no back image`);
    return { mimeType: 'image/webp', data: await readFile(path) };
  }

  /** The picture the image model starts from. */
  async readImage(template: DesignTemplate): Promise<StoredImage> {
    if (template.imageFileId) return this.files.readImage(template.imageFileId);
    const path = bundledImagePath(template.id);
    if (!path) throw new Error(`Template ${template.id} has no image`);
    return { mimeType: 'image/webp', data: await readFile(path) };
  }
}
