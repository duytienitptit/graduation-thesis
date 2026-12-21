import type { NumberStyle, TextStyle } from '@shirt-design/shared';

interface Face {
  variable: string;
  weight: number;
  italic?: boolean;
}

/** The font each style is drawn with; `lettering-fonts.ts` loads them. */
export const FACES: Record<TextStyle | NumberStyle, Face> = {
  block: { variable: '--font-display', weight: 400 },
  speed: { variable: '--font-speed', weight: 800, italic: true },
  slab: { variable: '--font-slab', weight: 400 },
  angular: { variable: '--font-angular', weight: 700 },
  script: { variable: '--font-script', weight: 400 },
  stencil: { variable: '--font-stencil', weight: 400 },
  inline: { variable: '--font-inline', weight: 400 },
};

export const faceStyle = (style: TextStyle | NumberStyle) => {
  const face = FACES[style];
  return {
    fontFamily: `var(${face.variable})`,
    fontWeight: face.weight,
    fontStyle: face.italic ? 'italic' : 'normal',
  };
};
