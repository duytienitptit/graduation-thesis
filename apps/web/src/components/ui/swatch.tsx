import { Check } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

const isLightHex = (hex: string) => {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 210;
};

function Swatch({
  label,
  hex,
  selected = false,
  disabled = false,
  showLabel = true,
  onClick,
  className,
}: {
  label: string;
  hex: string;
  selected?: boolean;
  disabled?: boolean;
  showLabel?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const light = isLightHex(hex);
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-11 items-center gap-2.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-[border-color,background-color] duration-150 ease-[var(--ease-out-expo)] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-45',
        selected
          ? 'border-foreground bg-surface-subtle font-semibold text-foreground ring-1 ring-foreground'
          : 'border-border bg-background text-foreground hover:border-foreground',
        !showLabel && 'size-11 justify-center p-0',
        className,
      )}
    >
      <span
        aria-hidden="true"
        style={{ backgroundColor: hex }}
        className={cn(
          'inline-flex size-5 shrink-0 items-center justify-center rounded-full',
          light ? 'border border-border-strong' : 'border border-foreground/15',
        )}
      >
        {selected && (
          <Check
            className={cn(
              'size-3 stroke-[2.75]',
              light ? 'text-foreground' : 'text-background',
            )}
          />
        )}
      </span>
      {showLabel && <span>{label}</span>}
    </button>
  );
}

export { Swatch };
