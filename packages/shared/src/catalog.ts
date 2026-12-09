export const SHIRT_TYPES = ['PRINTED', 'FOOTBALL', 'VOLLEYBALL'] as const;
export type ShirtType = (typeof SHIRT_TYPES)[number];

/** Gallery filter tags. */
export const OCCASIONS = ['class', 'team', 'company', 'event', 'friends', 'family'] as const;
export type Occasion = (typeof OCCASIONS)[number];

/** Upload limit for one image, in bytes. */
export const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** One spelling per size: "xxl" and "XXL" are "2XL", "XXXL" is "3XL". */
export function sizeKey(value: string) {
  const size = value.trim().toUpperCase();
  if (size === 'XXL') return '2XL';
  if (size === 'XXXL') return '3XL';
  return size;
}

/** A printed name longer than this asks whether it goes on one or two lines. */
export const LONG_NAME = 14;
