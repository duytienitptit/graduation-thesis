/** What a team kit template is tagged with, and where the customer's logo and team name go on it. */

/** Main colour of a kit, for the gallery filter. */
export const KIT_COLOURS = [
  'white',
  'black',
  'grey',
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'navy',
  'purple',
  'pink',
  'beige',
] as const;
export type KitColour = (typeof KIT_COLOURS)[number];

/**
 * The 6 shirts a print goes on (2026-12-22). Each has a picture of the blank shirt, named after its
 * id: small in `apps/web/public/demo/`, full size in `apps/api/assets/blanks/`.
 */
export const PRINTED_COLOURS = [
  { id: 'black', name: 'Đen', hex: '#121212' },
  { id: 'white', name: 'Trắng', hex: '#f8f8f6' },
  { id: 'beige', name: 'Be', hex: '#cec0a7' },
  { id: 'navy', name: 'Xanh navy', hex: '#1d2d50' },
  { id: 'washed-grey', name: 'Xám wash', hex: '#757677' },
  { id: 'washed-black', name: 'Đen wash', hex: '#363637' },
] as const;
export type PrintedColour = (typeof PRINTED_COLOURS)[number]['id'];

export const KIT_CUTS = ['men', 'women'] as const;
export type KitCut = (typeof KIT_CUTS)[number];

/** The same values as the volleyball sleeve question. */
export const KIT_SLEEVES = ['short', 'sleeveless'] as const;
export type KitSleeve = (typeof KIT_SLEEVES)[number];

/**
 * Kits whose pictures already carry a sample name and number (2026-12-21). Their lettering is part
 * of the design, so the customer never picks a font for them.
 * - national: a national team's or a club's kit; only the name and number change.
 * - custom: a team's or company's kit; the logo, team name, name and number change.
 */
export const KIT_GROUPS = ['national', 'custom'] as const;
export type KitGroup = (typeof KIT_GROUPS)[number];

/**
 * AI turns one press uses to make all 3 pictures of a kit. A national kit's front is the kit's own
 * picture, so only its back and close-up are made.
 */
export const KIT_TURNS: Record<KitGroup, number> = { national: 2, custom: 3 };

export const PRINT_SIZES = ['small', 'medium', 'large'] as const;
export type PrintSize = (typeof PRINT_SIZES)[number];

/** A centre point on a kit picture, as fractions of its width and height. */
export interface KitPoint {
  x: number;
  y: number;
}

/**
 * Print zones of a kit picture. Left and right are the wearer's, so "left" is on the right side of
 * the front picture. Only pictures in the blank-base frame have zones: a photo with a model does not.
 */
export interface KitZones {
  /** Chest width between the sleeves, as a fraction of the picture's width. Sizes are measured in it. */
  chest: number;
  /** Colour of the sample text, light or dark, so it reads on this kit. */
  ink: string;
  logoLeft: KitPoint;
  logoRight: KitPoint;
  team: KitPoint;
  backName: KitPoint;
  backNumber: KitPoint;
}

/** Logo width as a fraction of the chest. Real centimetres are still to be agreed with a print shop. */
export const LOGO_WIDTH: Record<PrintSize, number> = { small: 0.17, medium: 0.23, large: 0.3 };

/** Height of the team name's capitals as a fraction of the chest. A long name shrinks to TEAM_NAME_MAX. */
export const TEAM_NAME_HEIGHT: Record<PrintSize, number> = {
  small: 0.14,
  medium: 0.2,
  large: 0.27,
};
export const TEAM_NAME_MAX = 0.88;

/** Back name and number, as fractions of the chest: the number is about a third of the shirt's length. */
export const BACK_NAME_HEIGHT = 0.13;
export const BACK_NUMBER_HEIGHT = 0.62;

export const KIT_INKS = { light: '#ffffff', dark: '#111111' } as const;
export type KitInk = keyof typeof KIT_INKS;

/** Every blank base is made in one frame, so they share one set of zones. */
export const standardZones = (ink: KitInk): KitZones => ({
  chest: 0.46,
  ink: KIT_INKS[ink],
  logoLeft: { x: 0.635, y: 0.215 },
  logoRight: { x: 0.365, y: 0.215 },
  team: { x: 0.5, y: 0.335 },
  backName: { x: 0.5, y: 0.165 },
  backNumber: { x: 0.5, y: 0.325 },
});

/** A lettering style the customer can pick. The web draws it with a real font; the AI gets `prompt`. */
export interface Lettering {
  value: string;
  label: string;
  prompt: string;
}

/** Styles for the team name and the player name. */
export const TEXT_STYLES = [
  { value: 'block', label: 'Khối cao', prompt: 'tall, narrow, heavy block capitals' },
  { value: 'speed', label: 'Nghiêng', prompt: 'bold slanted italic sports lettering' },
  { value: 'slab', label: 'Chân vuông', prompt: 'heavy slab serif varsity lettering' },
  { value: 'angular', label: 'Góc cạnh', prompt: 'bold angular lettering with cut corners' },
  { value: 'script', label: 'Viết tay', prompt: 'flowing bold baseball script lettering' },
] as const satisfies readonly Lettering[];
export type TextStyle = (typeof TEXT_STYLES)[number]['value'];

/** Styles for the player number. */
export const NUMBER_STYLES = [
  { value: 'block', label: 'Khối cao', prompt: 'tall, narrow, heavy block digits' },
  { value: 'speed', label: 'Nghiêng', prompt: 'bold slanted italic sports digits' },
  { value: 'slab', label: 'Chân vuông', prompt: 'heavy slab serif varsity digits' },
  { value: 'stencil', label: 'Cắt nét', prompt: 'heavy stencil digits with thin cuts' },
  { value: 'inline', label: 'Viền trong', prompt: 'wide block digits with a thin inline stripe' },
] as const satisfies readonly Lettering[];
export type NumberStyle = (typeof NUMBER_STYLES)[number]['value'];
