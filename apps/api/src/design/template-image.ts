import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

/** The largest picture a manager may send; it is made smaller before it is stored. */
export const MAX_TEMPLATE_UPLOAD = 10 * 1024 * 1024;
/** The seeded templates are 1024 × 1024, so new ones match them. */
const SIDE = 1024;
const FORMATS = ['png', 'jpeg', 'webp'];

/**
 * Turns a manager's PNG, JPEG or WebP into the WebP the gallery and the image model use:
 * turned upright, at most 1024 px a side, metadata dropped. Anything else is refused.
 */
export async function toTemplateWebp(data: Buffer): Promise<Buffer> {
  let format: string | undefined;
  try {
    format = (await sharp(data).metadata()).format;
  } catch {
    format = undefined;
  }
  if (!format || !FORMATS.includes(format)) {
    throw new BadRequestException({
      code: 'invalid-image',
      message: 'Send a PNG, JPEG or WebP image',
    });
  }
  return sharp(data)
    .rotate()
    .resize(SIDE, SIDE, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}
