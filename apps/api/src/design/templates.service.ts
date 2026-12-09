import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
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
  bundledImagePath,
  DesignTemplate,
  NO_TEMPLATE,
  templateCard,
} from './templates.js';

export interface TemplateFilter {
  shirtType?: ShirtType;
  occasion?: string;
}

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
    return templates.map((template) => templateCard(template, this.hasImage(template)));
  }

  /** Any template, hidden ones too, so drafts made from one keep working. */
  find(id: string | undefined | null): Promise<DesignTemplate | null> {
    if (!id || id === NO_TEMPLATE) return Promise.resolve(null);
    return this.prisma.designTemplate.findUnique({ where: { id } });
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
    return templates.map((template) => adminTemplateCard(template, this.hasImage(template)));
  }

  /** A new template needs a picture; without `sortOrder` it goes last in its shirt type. */
  async create(admin: AuthUser, input: NewTemplateDto, image: Buffer | undefined) {
    if (!image)
      throw new BadRequestException({
        code: 'image-required',
        message: 'A template needs an image',
      });
    const defaults = this.checkDefaults(
      input.shirtType,
      input.defaults ?? USUAL_DEFAULTS[input.shirtType],
    );
    const imageFileId = await this.storeImage(admin, image);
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
    };
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.designTemplate.create({ data });
      await audit(tx, admin.id, 'TEMPLATE_CREATED', row.id, data);
      return row;
    });
    return adminTemplateCard(created, true);
  }

  /** Any of the fields, or `active` alone to hide or show it. The shirt type never changes. */
  async update(admin: AuthUser, id: string, input: TemplateChangesDto) {
    const template = await this.prisma.designTemplate.findUnique({ where: { id } });
    if (!template) throw new NotFoundException();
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
    return adminTemplateCard(updated, this.hasImage(updated));
  }

  /** A new picture. The old file stays, since AI jobs may still name the template. */
  async replaceImage(admin: AuthUser, id: string, image: Buffer | undefined) {
    if (!image) throw new BadRequestException({ code: 'image-required', message: 'Send an image' });
    if (!(await this.prisma.designTemplate.findUnique({ where: { id }, select: { id: true } }))) {
      throw new NotFoundException();
    }
    const imageFileId = await this.storeImage(admin, image);
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.designTemplate.update({ where: { id }, data: { imageFileId } });
      await audit(tx, admin.id, 'TEMPLATE_UPDATED', id, { imageFileId });
      return row;
    });
    return adminTemplateCard(updated, true);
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

  /** The picture the image model starts from. */
  async readImage(template: DesignTemplate): Promise<StoredImage> {
    if (template.imageFileId) return this.files.readImage(template.imageFileId);
    const path = bundledImagePath(template.id);
    if (!path) throw new Error(`Template ${template.id} has no image`);
    return { mimeType: 'image/webp', data: await readFile(path) };
  }
}
