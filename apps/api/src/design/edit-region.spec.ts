import { describe, expect, it } from '@jest/globals';
import sharp from 'sharp';
import { parseRegion, regionMask } from './edit-region.js';

const BOX = { x: 0.2, y: 0.4, width: 0.5, height: 0.1 };

describe('regionMask', () => {
  async function mask(width: number, height: number, region = BOX) {
    const picture = await sharp({ create: { width, height, channels: 3, background: '#336699' } })
      .jpeg()
      .toBuffer();
    const png = await regionMask(picture, region);
    const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
    return {
      png,
      data,
      info,
      at: (x: number, y: number) => data[(y * info.width + x) * info.channels],
    };
  }

  it('is a black and white PNG exactly as large as the picture', async () => {
    const { png, data, info } = await mask(750, 1000);
    expect((await sharp(png).metadata()).format).toBe('png');
    expect([info.width, info.height]).toEqual([750, 1000]);
    expect([...new Set(data)].sort((a, b) => a - b)).toEqual([0, 255]);
  });

  it('is white inside the box only', async () => {
    const { at } = await mask(1000, 1000);
    expect([at(200, 400), at(699, 499)]).toEqual([255, 255]);
    expect([at(199, 400), at(200, 399), at(701, 450), at(450, 501)]).toEqual([0, 0, 0, 0]);
  });

  it('reaches the edges and always has a white pixel', async () => {
    const whole = await mask(600, 600, { x: 0, y: 0, width: 1, height: 1 });
    expect(new Set(whole.data)).toEqual(new Set([255]));
    expect((await mask(1, 1, { x: 1, y: 1, width: 0, height: 0 })).at(0, 0)).toBe(255);
  });
});

describe('parseRegion', () => {
  it('takes a box, and drops what is not part of it', () => {
    expect(parseRegion({ ...BOX, other: 1 })).toEqual(BOX);
    expect(parseRegion({ x: 0, y: 0, width: 1, height: 1 })).toBeTruthy();
  });

  it.each([
    ['reaches outside the picture', { ...BOX, x: 0.8 }],
    ['starts outside the picture', { ...BOX, y: -0.1 }],
    ['is too small', { ...BOX, height: 0.001 }],
    ['has text for a number', { ...BOX, width: '0.5' }],
    ['has no size', { x: 0.1, y: 0.1 }],
  ])('refuses a box that %s', (_name, region) => {
    expect(() => parseRegion(region)).toThrow('The area to change is not valid');
  });
});
