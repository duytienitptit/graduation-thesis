import type { Product } from '@/lib/api';

/** The cheapest single shirt of a product, before quantity discounts. */
const lowest = (product: Product) =>
  [product.colours, product.materials, product.sizes].reduce(
    (sum, options) => sum + Math.min(...options.map((option) => option.price)),
    product.basePrice,
  );

/** "Từ … ₫" for each shirt type on sale; empty while the catalog cannot be read. */
export function startingPrices(products: Product[] | null): Partial<Record<string, number>> {
  const prices: Partial<Record<string, number>> = {};
  for (const product of products ?? []) {
    const price = lowest(product);
    prices[product.shirtType] = Math.min(prices[product.shirtType] ?? price, price);
  }
  return prices;
}
