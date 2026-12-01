'use client';

import { Check } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

function PictureCard({
  label,
  hint,
  imageSrc,
  selected = false,
  disabled = false,
  onClick,
  className,
}: {
  label: string;
  hint?: string;
  imageSrc?: string | null;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const [imageMissing, setImageMissing] = React.useState(false);

  React.useEffect(() => {
    setImageMissing(false);
  }, [imageSrc]);

  const showImage = Boolean(imageSrc) && !imageMissing;

  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'group relative flex min-h-11 w-full flex-col overflow-hidden rounded-sm border bg-card text-left transition-[border-color,transform] duration-150 ease-[var(--ease-out-expo)] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-45',
        selected
          ? 'border-foreground ring-1 ring-foreground'
          : 'border-border hover:border-foreground',
        className,
      )}
    >
      {showImage ? (
        <span className="relative aspect-square w-full overflow-hidden bg-surface-stone">
          {/* eslint-disable-next-line @next/next/no-img-element -- dynamic option and template assets */}
          <img
            src={imageSrc!}
            alt=""
            aria-hidden="true"
            onError={() => setImageMissing(true)}
            className="size-full object-cover transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:scale-[1.025]"
          />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="flex h-12 w-full items-center justify-between border-b border-border bg-surface-stone px-3.5"
        >
          <span className="h-1 w-6 rounded-full bg-foreground/25 transition-colors group-hover:bg-foreground" />
        </span>
      )}

      <span className="flex flex-1 flex-col justify-between gap-1 p-3.5">
        <span className="text-sm font-medium leading-snug text-foreground">{label}</span>
        {hint && <span className="text-xs leading-relaxed text-muted-foreground">{hint}</span>}
      </span>

      {selected && (
        <span
          aria-hidden="true"
          className="absolute top-2.5 right-2.5 inline-flex size-6 items-center justify-center rounded-full bg-foreground text-background"
        >
          <Check className="size-3.5 stroke-[2.5]" />
        </span>
      )}
    </button>
  );
}

export { PictureCard };
