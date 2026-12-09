'use client';

import { ColouredShirtPreview } from '@/components/common';
import { Button } from '@/components/ui/button';
import type { Product } from '@/lib/api';

export function ColourPicker({ product, choose }: {
  product: Product;
  choose: (id: string, name: string) => void;
}) {
  return (
    <div role="group" aria-label="Ảnh minh họa màu áo" className="grid max-w-md grid-cols-4 gap-2">
      {product.colours.map(colour => (
        <button
          key={colour.id}
          type="button"
          onClick={() => choose(colour.id, colour.name)}
          className="overflow-hidden rounded-xl border border-border bg-background text-center text-xs font-medium hover:border-[#547868] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <div className="aspect-square overflow-hidden bg-surface-stone">
            <ColouredShirtPreview
              shirtType={product.shirtType}
              colourHex={colour.hex}
              className="origin-[50%_47%] scale-[1.5]"
            />
          </div>
          <span className="flex min-h-8 items-center justify-center gap-1 px-1 py-1.5 leading-tight">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full border border-border-strong" style={{ backgroundColor: colour.hex }} />
            {colour.name}
          </span>
        </button>
      ))}
    </div>
  );
}

const sizeGuide: Record<string, { weight: string; height: string; alias?: string }> = {
  S: { weight: '40–50', height: '145–155' },
  M: { weight: '50–60', height: '155–163' },
  L: { weight: '60–70', height: '163–170' },
  XL: { weight: '70–80', height: '170–178' },
  '2XL': { weight: '80–90', height: '178–185', alias: 'XXL' },
  '3XL': { weight: '90–100', height: '185–193', alias: 'XXXL' },
};

export function sizeKey(value: string) {
  const size = value.trim().toUpperCase();
  if (size === 'XXL') return '2XL';
  if (size === 'XXXL') return '3XL';
  return size;
}

export function SizePicker({ sizes, choose }: {
  sizes: Product['sizes'];
  /** Without it, the table is only a size guide. */
  choose?: (id: string, name: string) => void;
}) {
  return (
    <div className="max-w-md overflow-hidden rounded-xl border border-border bg-background">
      <table className="w-full text-left text-xs tabular-nums">
        <caption className="sr-only">Bảng size áo tham khảo</caption>
        <thead className="bg-[#e8efe7] text-[#24483d]">
          <tr>
            <th scope="col" className="px-2.5 py-2">Size</th>
            <th scope="col" className="px-2.5 py-2">Cân nặng (kg)</th>
            <th scope="col" className="px-2.5 py-2">Chiều cao (cm)</th>
          </tr>
        </thead>
        <tbody>
          {sizes.map(size => {
            const guide = sizeGuide[sizeKey(size.id)] ?? sizeGuide[sizeKey(size.name)];
            return (
              <tr key={size.id} className="border-t border-border even:bg-surface-subtle/55">
                <th scope="row" className="px-2.5 py-0.5">
                  {!choose ? <span className="inline-block px-1.5 py-1.5 font-medium">{size.name}</span> : <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="h-8 px-1.5 text-xs max-sm:min-h-9"
                    onClick={() => choose(size.id, size.name)}
                  >
                    {size.name}
                    {guide?.alias && guide.alias !== size.name.toUpperCase() && (
                      <span className="text-muted-foreground">({guide.alias})</span>
                    )}
                  </Button>}
                </th>
                <td className="px-2.5 py-1">{guide?.weight ?? '—'}</td>
                <td className="px-2.5 py-1">{guide?.height ?? '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
