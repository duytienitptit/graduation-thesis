import { BadRequestException } from '@nestjs/common';
import type { SpecSnapshot } from '../design/design-session.service.js';
import { Product, Quote } from '../integrations/catalog/catalog.port.js';
import { chooseOptions, quote, rosterQuote } from '../integrations/catalog/pricing.js';

/**
 * Where the order's price came from.
 * CATALOG: the catalog price when ordered. SAVED: the catalog no longer offers these specs, so the
 * price shown when designing began, for the admin to check by phone. NONE: no price yet, for the
 * admin to set. ADMIN: set by an admin after a call.
 */
export type PriceSource = 'CATALOG' | 'SAVED' | 'NONE' | 'ADMIN';

export interface OrderSnapshot {
  product: SpecSnapshot['product'];
  colour: SpecSnapshot['colour'];
  /** A team kit whose colours come from the design; `colour` is then only the pricing row. */
  colourFromDesign?: boolean;
  material: SpecSnapshot['material'];
  size: string;
  quantity: number;
  quote: Quote | null;
  members?: NonNullable<SpecSnapshot['kitOrder']>['members'];
  priceSource: PriceSource;
  coupon?: {
    id: string;
    code: string;
    kind: 'PERCENT' | 'FIXED';
    value: number;
    subtotal: number;
    discountAmount: number;
  };
}

/** The locked product's specs, priced when ordered (stage C of the overview). */
export function orderSnapshot(specs: SpecSnapshot, product: Product | null): OrderSnapshot {
  const base = {
    product: specs.product,
    colour: specs.colour,
    ...(specs.colourFromDesign ? { colourFromDesign: true } : {}),
    material: specs.material,
    size: specs.size,
    quantity: specs.quantity,
    ...(specs.kitOrder ? { members: specs.kitOrder.members } : {}),
  };
  try {
    if (specs.kitOrder?.ready)
      return {
        ...base,
        quote: rosterQuote(product, specs, specs.kitOrder.members),
        priceSource: 'CATALOG',
      };
    const chosen = chooseOptions(product, {
      productId: specs.product.id,
      colourId: specs.colour.id,
      materialId: specs.material.id,
      size: specs.size,
      quantity: specs.quantity,
    });
    const price = quote(chosen.product, chosen, specs.quantity);
    return { ...base, quote: price, priceSource: 'CATALOG' };
  } catch (error) {
    // Switched off, or a choice left the catalog: the customer designed it, so it still goes in.
    if (!(error instanceof BadRequestException)) throw error;
    return specs.quote
      ? { ...base, quote: specs.quote, priceSource: 'SAVED' }
      : { ...base, quote: null, priceSource: 'NONE' };
  }
}

/** What production sees: what to print, without the price. */
export function printSpecs({ quote: _, priceSource: __, coupon: ___, ...specs }: OrderSnapshot) {
  return specs;
}

/** A unit price an admin agreed by phone replaces the catalog's breakdown. */
export function adminQuote(unitPrice: number, quantity: number): Quote {
  return {
    listUnitPrice: unitPrice,
    discountPercent: 0,
    unitPrice,
    quantity,
    total: unitPrice * quantity,
    currency: 'VND',
  };
}
