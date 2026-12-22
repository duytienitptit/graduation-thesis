import { BadRequestException } from '@nestjs/common';
import { MIN_REGION_SIDE, type EditRegion } from '@shirt-design/shared';
import sharp from 'sharp';
import { FilesPort } from '../integrations/files/files.port.js';

/** Room for the browser's rounding, in shares of the picture. */
const SLACK = 0.001;

const between = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max;

/** Checks the box the browser sent. */
export function parseRegion(region: Record<string, unknown>): EditRegion {
  const { x, y, width, height } = region;
  if (
    between(x, 0, 1) &&
    between(y, 0, 1) &&
    between(width, MIN_REGION_SIDE - SLACK, 1 - x + SLACK) &&
    between(height, MIN_REGION_SIDE - SLACK, 1 - y + SLACK)
  ) {
    return { x, y, width, height };
  }
  throw new BadRequestException('The area to change is not valid');
}

/**
 * The box as the PNG Google asks for: exactly as large as the image, white where the image may
 * change and black where it stays.
 */
export async function regionMask(image: Buffer, region: EditRegion): Promise<Buffer> {
  const { width, height } = await sharp(image).metadata();
  // Rounded outwards and kept inside, so even a tiny image has a white pixel.
  const left = Math.min(width - 1, Math.floor(region.x * width));
  const top = Math.min(height - 1, Math.floor(region.y * height));
  const right = Math.min(width, Math.ceil((region.x + region.width) * width));
  const bottom = Math.min(height, Math.ceil((region.y + region.height) * height));
  const pixels = Buffer.alloc(width * height);
  for (let row = top; row < bottom; row++) {
    pixels.fill(255, row * width + left, row * width + right);
  }
  return sharp(pixels, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();
}

/** Stores the mask for the image `fileId` and returns the mask's own file id. */
export async function saveRegionMask(
  files: FilesPort,
  ownerId: string,
  fileId: string,
  region: EditRegion,
): Promise<string> {
  const { data } = await files.readImage(fileId);
  const mask = { mimeType: 'image/png', data: await regionMask(data, region) };
  return files.saveImage(ownerId, mask, 'REFERENCE');
}
