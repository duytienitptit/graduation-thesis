import { resolve } from 'node:path';
import type { DesignTemplate as TemplateRow } from '../generated/prisma/client.js';
import { PRINTED_COLOURS, type KitGroup, type KitZones } from '@shirt-design/shared';
import type { Occasion } from './templates.data.js';

export type { Occasion };
export type DesignTemplate = TemplateRow;

/** The template answer for "Tự thiết kế từ đầu". */
export const NO_TEMPLATE = 'none';

/** Marks a template image among an AI job's references, which are otherwise file ids. */
export const TEMPLATE_REFERENCE = 'template:';

/** The back picture of a template among an AI job's references. */
export const templateBackReference = (id: string) => `${TEMPLATE_REFERENCE}${id}${BACK_SUFFIX}`;
const BACK_SUFFIX = ':back';

/** Which picture a `template:` reference names. */
export function parseTemplateReference(reference: string): { id: string; side: TemplateSide } {
  const id = reference.slice(TEMPLATE_REFERENCE.length);
  return id.endsWith(BACK_SUFFIX)
    ? { id: id.slice(0, -BACK_SUFFIX.length), side: 'back' }
    : { id, side: 'front' };
}

/** Marks the picture of a blank printed shirt among an AI job's references, by its colour id. */
export const BLANK_REFERENCE = 'blank:';

/** The blank shirt a customer's own print goes on; null for a colour without a picture. */
export const blankImagePath = (colourId: string) =>
  PRINTED_COLOURS.some((colour) => colour.id === colourId)
    ? resolve(process.cwd(), 'assets/blanks', `${colourId}.webp`)
    : null;

/** Images of the seeded templates ship with the API, which reads them to send to the image model. */
const IMAGE_DIR = resolve(process.cwd(), 'assets/templates');

/** Only ids from the table become a path, and only plain ones, so no id can reach another file. */
export const bundledImagePath = (id: string) =>
  /^[a-z0-9-]+$/.test(id) ? resolve(IMAGE_DIR, `${id}.webp`) : null;

/** The picture of a kit's back, beside its front. */
export const bundledBackPath = (id: string) => bundledImagePath(`${id}-back`);

export type TemplateSide = 'front' | 'back';

/** Which pictures a template has; a kit without a back shows its front only. */
export interface TemplateImages {
  front: boolean;
  back: boolean;
}

const version = (fileId: string | null) => (fileId ? `?v=${fileId.slice(0, 8)}` : '');

/** What the gallery shows: no prompt wording, and the image's address only when it exists. */
export function templateCard(template: DesignTemplate, has: TemplateImages) {
  const { id, shirtType, name, detail, occasions, style, defaults } = template;
  const { colour, cut, sleeve, zones, kitGroup } = template;
  return {
    id,
    shirtType,
    name,
    detail,
    occasions,
    style,
    defaults,
    // An uploaded image gets its file in the address, so a new picture is not hidden by the cache.
    image: has.front ? `/design/templates/${id}/image${version(template.imageFileId)}` : null,
    backImage: has.back
      ? `/design/templates/${id}/back-image${version(template.backImageFileId)}`
      : null,
    colour,
    cut,
    sleeve,
    zones: zones as KitZones | null,
    kitGroup: kitGroup as KitGroup | null,
  };
}

/** What a manager sees: the card plus the prompt wording, whether it is shown, and its order. */
export function adminTemplateCard(template: DesignTemplate, has: TemplateImages) {
  return {
    ...templateCard(template, has),
    promptHint: template.promptHint,
    active: template.active,
    sortOrder: template.sortOrder,
    uploadedImage: !!template.imageFileId,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
  };
}
