'use client';

import { Button } from '@/components/ui/button';
import type { Product } from '@/lib/api';
import { sizeKey } from '@shirt-design/shared';

const sizeGuide: Record<string, { weight: string; height: string; alias?: string }> = {
  S: { weight: '40–50', height: '145–155' },
  M: { weight: '50–60', height: '155–163' },
  L: { weight: '60–70', height: '163–170' },
  XL: { weight: '70–80', height: '170–178' },
  '2XL': { weight: '80–90', height: '178–185', alias: 'XXL' },
  '3XL': { weight: '90–100', height: '185–193', alias: 'XXXL' },
};

export { sizeKey };

export function SizePicker({
  sizes,
  choose,
  selected,
}: {
  sizes: Product['sizes'];
  selected?: string;
  /** Without it, the table is only a size guide. */
  choose?: (id: string, name: string) => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background">
      <table className="w-full text-center text-[13px] tabular-nums">
        <caption className="sr-only">Bảng size áo tham khảo</caption>
        <thead className="bg-surface-subtle text-foreground">
          <tr>
            <th scope="col" className="px-1 py-2.5">
              Size
            </th>
            <th scope="col" className="px-1 py-2.5">
              Cân nặng (kg)
            </th>
            <th scope="col" className="px-1 py-2.5">
              Chiều cao (cm)
            </th>
          </tr>
        </thead>
        <tbody>
          {sizes.map((size) => {
            const guide = sizeGuide[sizeKey(size.id)] ?? sizeGuide[sizeKey(size.name)];
            return (
              <tr
                key={size.id}
                className={
                  selected === size.id
                    ? 'border-t border-border bg-surface-subtle font-semibold text-foreground'
                    : 'border-t border-border even:bg-surface-subtle/55'
                }
              >
                <th scope="row" className="w-1/4 px-1 py-0.5">
                  {!choose ? (
                    <span className="inline-block px-1.5 py-2 font-semibold">{size.name}</span>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      aria-pressed={selected === size.id}
                      className="h-9 min-w-12 px-2 text-sm aria-pressed:bg-foreground aria-pressed:text-white max-sm:min-h-10"
                      onClick={() => choose(size.id, size.name)}
                    >
                      {size.name}
                      {guide?.alias && guide.alias !== size.name.toUpperCase() && (
                        <span className="text-muted-foreground">({guide.alias})</span>
                      )}
                    </Button>
                  )}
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
