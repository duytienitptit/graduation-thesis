import type { ShirtType } from '@shirt-design/shared';

export type { ShirtType };

export interface CatalogOption {
  id: string;
  name: string;
}

export interface ColourOption extends CatalogOption {
  hex: string;
}

/** A choice with the price it adds to each shirt, in VND. */
export type Priced<T> = T & { price: number };

/** From this quantity on, every shirt costs `percent` less. */
export interface QuantityDiscount {
  minQuantity: number;
  percent: number;
}

export interface Product {
  id: string;
  name: string;
  /** Selects the question set. */
  shirtType: ShirtType;
  description: string;
  /** VND per shirt, before choices and discounts. */
  basePrice: number;
  colours: Priced<ColourOption>[];
  materials: Priced<CatalogOption>[];
  /** The id is the size label, such as "M". */
  sizes: Priced<CatalogOption>[];
  discounts: QuantityDiscount[];
  /** Off: hidden from the catalog and refused for new sessions. */
  active: boolean;
}

/** What the customer picks before designing. */
export interface ChosenSpecs {
  productId: string;
  colourId: string;
  materialId: string;
  size: string;
  quantity: number;
}

/** The price for chosen specs at one moment. Prices are whole VND. */
export interface Quote {
  /** Base price plus the chosen colour, material and size, for one shirt. */
  listUnitPrice: number;
  discountPercent: number;
  /** After the quantity discount, rounded to the dong. */
  unitPrice: number;
  quantity: number;
  total: number;
  currency: 'VND';
}

/**
 * What the app needs from the product catalog.
 * PrismaCatalogService (Person 1's catalog, in the Product table) provides it.
 */
export abstract class CatalogPort {
  /** Products on sale. */
  abstract listProducts(): Promise<Product[]>;
  /** Any product, switched off or not, so existing sessions keep their question set. */
  abstract getProduct(id: string): Promise<Product | null>;
}
