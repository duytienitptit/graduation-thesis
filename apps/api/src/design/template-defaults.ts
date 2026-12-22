import { ShirtType } from '../generated/prisma/enums.js';
import { Answers } from './answers.js';

/**
 * The answers a manager's new template fills in, unless the manager sends others: the values most
 * seeded templates of the shirt type use. A team kit's pattern follows the template picture.
 */
export const USUAL_DEFAULTS: Record<ShirtType, Answers> = {
  // The customer describes a change to the picture, so a print answers nothing.
  PRINTED: {},
  FOOTBALL: {
    pattern: 'custom-description',
    pattern_description: 'Giữ họa tiết và phối màu như ảnh mẫu.',
    collar: 'v-neck',
  },
  VOLLEYBALL: {
    pattern: 'custom-description',
    pattern_description: 'Giữ họa tiết và phối màu như ảnh mẫu.',
    sleeve: 'short',
  },
};
