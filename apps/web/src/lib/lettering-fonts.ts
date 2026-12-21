import {
  Alfa_Slab_One,
  Black_Ops_One,
  Bungee_Inline,
  Chakra_Petch,
  Kanit,
  Lobster,
} from 'next/font/google';

// The real fonts behind TEXT_STYLES and NUMBER_STYLES. A browser only downloads the ones it shows.
const speed = Kanit({
  subsets: ['vietnamese', 'latin'],
  weight: '800',
  style: 'italic',
  variable: '--font-speed',
  display: 'swap',
  preload: false,
});
const slab = Alfa_Slab_One({
  subsets: ['vietnamese', 'latin'],
  weight: '400',
  variable: '--font-slab',
  display: 'swap',
  preload: false,
});
const angular = Chakra_Petch({
  subsets: ['vietnamese', 'latin'],
  weight: '700',
  variable: '--font-angular',
  display: 'swap',
  preload: false,
});
const script = Lobster({
  subsets: ['vietnamese', 'latin'],
  weight: '400',
  variable: '--font-script',
  display: 'swap',
  preload: false,
});
const stencil = Black_Ops_One({
  subsets: ['vietnamese', 'latin'],
  weight: '400',
  variable: '--font-stencil',
  display: 'swap',
  preload: false,
});
const inline = Bungee_Inline({
  subsets: ['vietnamese', 'latin'],
  weight: '400',
  variable: '--font-inline',
  display: 'swap',
  preload: false,
});

/** Goes on <html>, so dialogs have the fonts too. */
export const letteringFonts = [speed, slab, angular, script, stencil, inline]
  .map((font) => font.variable)
  .join(' ');
