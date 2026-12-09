import { resolve } from 'node:path';
import type { DesignTemplate as TemplateRow } from '../generated/prisma/client.js';
import type { Occasion } from './templates.data.js';

export type { Occasion };
export type DesignTemplate = TemplateRow;

/** The template answer for "Tự thiết kế từ đầu". */
export const NO_TEMPLATE = 'none';

/** Marks a template image among an AI job's references, which are otherwise file ids. */
export const TEMPLATE_REFERENCE = 'template:';

/** Images of the seeded templates ship with the API, which reads them to send to the image model. */
const IMAGE_DIR = resolve(process.cwd(), 'assets/templates');

/** Only ids from the table become a path, and only plain ones, so no id can reach another file. */
export const bundledImagePath = (id: string) =>
  /^[a-z0-9-]+$/.test(id) ? resolve(IMAGE_DIR, `${id}.webp`) : null;

/** What the gallery shows: no prompt wording, and the image's address only when it exists. */
export function templateCard(template: DesignTemplate, hasImage: boolean) {
  const { id, shirtType, name, detail, occasions, style, defaults } = template;
  return {
    id,
    shirtType,
    name,
    detail,
    occasions,
    style,
    defaults,
    // An uploaded image gets its file in the address, so a new picture is not hidden by the cache.
    image: hasImage
      ? `/design/templates/${id}/image${template.imageFileId ? `?v=${template.imageFileId.slice(0, 8)}` : ''}`
      : null,
  };
}

/** What a manager sees: the card plus the prompt wording, whether it is shown, and its order. */
export function adminTemplateCard(template: DesignTemplate, hasImage: boolean) {
  return {
    ...templateCard(template, hasImage),
    promptHint: template.promptHint,
    active: template.active,
    sortOrder: template.sortOrder,
    uploadedImage: !!template.imageFileId,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
  };
}
