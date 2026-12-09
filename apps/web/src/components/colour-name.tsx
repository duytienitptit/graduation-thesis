import { colourFromDesign } from '@/lib/api';
import { cn } from '@/lib/utils';

type Spec = { colourFromDesign?: boolean; colour: { name: string; hex: string } };

/** ", đỏ" after a product name, or nothing for a team kit coloured by its design. */
export const colourSuffix = (spec: Spec) => (colourFromDesign(spec) ? '' : `, ${spec.colour.name.toLowerCase()}`);

/** The shirt colour with its swatch, or "Theo thiết kế" for a team kit coloured by its design. */
export function ColourName({ spec, className }: { spec: Spec; className?: string }) {
  if (colourFromDesign(spec)) return <span className={className}>Theo thiết kế</span>;
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        aria-hidden="true"
        className="size-3.5 shrink-0 rounded-full border border-border-strong"
        style={{ background: spec.colour.hex }}
      />
      {spec.colour.name}
    </span>
  );
}
