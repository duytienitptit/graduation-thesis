'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export const STUDIO_STEPS = ['Thiết kế', 'Số lượng và size', 'Duyệt và chốt', 'Đặt cọc'] as const;

/** The 4 steps from design to deposit. A step the customer can reach is a button. */
export function StepBar({
  current,
  reachable = [current],
  onSelect,
}: {
  current: number;
  reachable?: number[];
  onSelect?: (step: number) => void;
}) {
  return (
    <nav aria-label="Các bước đặt áo" className="mb-6">
      <ol className="grid grid-cols-4 gap-2">
        {STUDIO_STEPS.map((label, index) => {
          const isCurrent = index === current;
          const done = index < current;
          const canGo = !isCurrent && reachable.includes(index) && !!onSelect;
          const body = (
            <>
              <span
                className={cn(
                  'block h-1 w-full rounded-full transition-colors duration-200',
                  isCurrent ? 'bg-foreground' : done ? 'bg-foreground/45' : 'bg-border',
                )}
              />
              <span className="mt-2 flex items-center gap-1.5 text-xs sm:text-sm">
                <span
                  className={cn(
                    'grid size-5 shrink-0 place-items-center rounded-full text-[0.6875rem] font-semibold tabular-nums',
                    isCurrent
                      ? 'bg-foreground text-background'
                      : done
                        ? 'bg-foreground/15 text-foreground'
                        : 'bg-surface-subtle text-muted-foreground',
                  )}
                >
                  {done ? <Check className="size-3" aria-hidden="true" /> : index + 1}
                </span>
                {/* Four labels do not fit a phone: there only the current one shows. */}
                <span
                  className={cn(
                    'truncate',
                    isCurrent
                      ? 'font-semibold text-foreground'
                      : 'sr-only text-muted-foreground sm:not-sr-only',
                  )}
                >
                  {label}
                </span>
              </span>
            </>
          );
          return (
            <li key={label} aria-current={isCurrent ? 'step' : undefined}>
              {canGo ? (
                <button
                  type="button"
                  onClick={() => onSelect(index)}
                  className="block w-full rounded-xs text-left outline-none hover:[&_span]:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {body}
                </button>
              ) : (
                <div className={cn(!isCurrent && !done && 'opacity-70')}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
