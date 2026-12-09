'use client';

import { useEffect, useState } from 'react';
import { listProducts, money, Product } from '@/lib/api';

/** The cheapest single shirt in the catalog, before quantity discounts. */
const lowest = (products: Product[]) =>
  Math.min(
    ...products.map(
      (p) =>
        p.basePrice +
        Math.min(0, ...p.colours.map((o) => o.price)) +
        Math.min(0, ...p.materials.map((o) => o.price)) +
        Math.min(0, ...p.sizes.map((o) => o.price)),
    ),
  );

/** "Áo từ 95.000 ₫" from the live catalog; renders nothing until the prices arrive. */
export function StartingPrice({ className }: { className?: string }) {
  const [price, setPrice] = useState<number | null>(null);
  useEffect(() => {
    listProducts()
      .then((products) => products.length && setPrice(lowest(products)))
      .catch(() => undefined);
  }, []);
  if (price === null) return null;
  return (
    <span className={className}>
      Áo từ <span className="tabular-nums">{money(price)}</span>
    </span>
  );
}
