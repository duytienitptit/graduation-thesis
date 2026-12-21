import type {
  KitColour,
  KitCut,
  KitSleeve,
  KitGroup,
  KitZones,
  Occasion,
} from '@shirt-design/shared';
import { api, apiUrl } from './client';
import { type Answers } from './design';

const VND = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

export interface Option {
  id: string;
  name: string;
}

/** A choice with the price it adds to each shirt, in VND. */
export type PricedOption = Option & { price: number };

export interface Product extends Option {
  shirtType: string;
  description: string;
  basePrice: number;
  colours: (PricedOption & { hex: string })[];
  materials: PricedOption[];
  /** The id is the size label, such as "M". */
  sizes: PricedOption[];
  discounts: { minQuantity: number; percent: number }[];
}

export interface ChosenSpecs {
  productId: string;
  colourId: string;
  materialId: string;
  size: string;
  quantity: number;
}

export interface Quote {
  listUnitPrice: number;
  discountPercent: number;
  unitPrice: number;
  quantity: number;
  total: number;
  currency: 'VND';
}

export const money = (value: number) => VND.format(value);

/**
 * True when a team kit takes its colours from the design, so the catalog colour is only for
 * pricing. Orders from before the flag carry the draft's colour name "Theo thiết kế".
 */
export const colourFromDesign = (spec: { colourFromDesign?: boolean; colour: { name: string } }) =>
  !!spec.colourFromDesign || spec.colour.name === 'Theo thiết kế';

export const listProducts = () => api<Product[]>('/catalog/products');

export const getQuote = (specs: ChosenSpecs) =>
  api<Quote>('/catalog/quote', { method: 'POST', body: JSON.stringify(specs) });

export interface DesignTemplate {
  id: string;
  shirtType: string;
  name: string;
  /** The card's second line, such as "Meme hài · Minh họa giữa ngực"; may be empty. */
  detail: string;
  occasions: Occasion[];
  style: string;
  defaults: Answers;
  /** The API path of the preview image, or null while it does not exist. */
  image: string | null;
  /** Team kits: the back's picture, or null when only the front has one. */
  backImage: string | null;
  colour: KitColour | null;
  cut: KitCut | null;
  sleeve: KitSleeve | null;
  /** Where the logo and the team name go; null when the picture is not a blank base. */
  zones: KitZones | null;
  /** Set when the pictures already show a sample name and number: only those change, not the lettering. */
  kitGroup: KitGroup | null;
}

export const listTemplates = () => api<DesignTemplate[]>('/design/templates');

/** Template images are served by the API, so their path needs the API's address. */
export const templateImageUrl = (template: DesignTemplate) =>
  template.image ? `${apiUrl}${template.image}` : null;

export const templateBackUrl = (template: DesignTemplate) =>
  template.backImage ? `${apiUrl}${template.backImage}` : null;
