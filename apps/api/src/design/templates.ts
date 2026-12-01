import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ShirtType } from '../integrations/catalog/catalog.port.js';
import { DesignTemplate, Occasion, TEMPLATES } from './templates.data.js';

export type { DesignTemplate, Occasion };

/** The template answer for "Tự thiết kế từ đầu". */
export const NO_TEMPLATE = 'none';

/** Marks a template image among an AI job's references, which are otherwise file ids. */
export const TEMPLATE_REFERENCE = 'template:';

/** Template images ship with the API, which reads them to send to the image model. */
const IMAGE_DIR = resolve(process.cwd(), 'assets/templates');

export const findTemplate = (id: string | undefined) => TEMPLATES.find((t) => t.id === id);

export const templatesFor = (shirtType: ShirtType) => TEMPLATES.filter((t) => t.shirtType === shirtType);

export const templateImagePath = (id: string) => resolve(IMAGE_DIR, `${id}.webp`);

/** The owner adds the images later (docs/06-image-prompts.md); until then there is none. */
export const hasTemplateImage = (id: string) => !!findTemplate(id) && existsSync(templateImagePath(id));

/** What the gallery shows: no prompt wording, and the image's address only when it exists. */
export function templateCard(template: DesignTemplate) {
  const { promptHint: _, ...card } = template;
  return {
    ...card,
    image: hasTemplateImage(template.id) ? `/design/templates/${template.id}/image` : null,
  };
}
