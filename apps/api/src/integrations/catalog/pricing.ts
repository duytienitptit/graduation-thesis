import { BadRequestException } from '@nestjs/common';
import { ChosenSpecs, Priced, Product, Quote } from './catalog.port.js';

/** The chosen options of a product on sale, or a 400 naming what is not available. */
export function chooseOptions(product: Product | null, specs: ChosenSpecs) {
  if (!product?.active) throw new BadRequestException('Unknown product');

  const colour = product.colours.find((option) => option.id === specs.colourId);
  const material = product.materials.find((option) => option.id === specs.materialId);
  const size = product.sizes.find((option) => option.id === specs.size);
  if (!colour) throw new BadRequestException('Colour is not available for this product');
  if (!material) throw new BadRequestException('Material is not available for this product');
  if (!size) throw new BadRequestException('Size is not available for this product');
  return { product, colour, material, size };
}

/** Person 1's pricing: base plus each choice, less the largest discount the quantity reaches. */
export function quote(
  product: Product,
  chosen: { colour: Priced<object>; material: Priced<object>; size: Priced<object> },
  quantity: number,
): Quote {
  const listUnitPrice =
    product.basePrice + chosen.colour.price + chosen.material.price + chosen.size.price;
  const discountPercent = Math.max(
    0,
    ...product.discounts
      .filter((discount) => quantity >= discount.minQuantity)
      .map((discount) => discount.percent),
  );
  const unitPrice = Math.round((listUnitPrice * (100 - discountPercent)) / 100);
  return {
    listUnitPrice,
    discountPercent,
    unitPrice,
    quantity,
    total: unitPrice * quantity,
    currency: 'VND',
  };
}

/** Each size keeps its own surcharge. The quantity discount applies across the entire team. */
export function rosterQuote(
  product: Product | null,
  specs: { product: { id: string }; colour: { id: string }; material: { id: string } },
  members: { size: string }[],
): Quote {
  const counts = new Map<string, number>();
  for (const m of members) counts.set(m.size, (counts.get(m.size) ?? 0) + 1);
  let total = 0,
    listTotal = 0,
    discountPercent = 0;
  for (const [size, count] of counts) {
    const chosen = chooseOptions(product, {
      productId: specs.product.id,
      colourId: specs.colour.id,
      materialId: specs.material.id,
      size,
      quantity: members.length,
    });
    const price = quote(chosen.product, chosen, members.length);
    total += price.unitPrice * count;
    listTotal += price.listUnitPrice * count;
    discountPercent = price.discountPercent;
  }
  return {
    total,
    quantity: members.length,
    unitPrice: Math.round(total / members.length),
    listUnitPrice: Math.round(listTotal / members.length),
    discountPercent,
    currency: 'VND',
  };
}
