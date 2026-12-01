import { Check } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface StepItem {
  id: string;
  label: string;
  complete?: boolean;
}

function Stepper({
  steps,
  currentIndex,
  onSelectStep,
  className,
}: {
  steps: StepItem[];
  currentIndex: number;
  onSelectStep?: (index: number) => void;
  className?: string;
}) {
  return (
    <nav aria-label="Các bước thực hiện" className={cn('w-full', className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-foreground">
          {steps[currentIndex]?.label}
        </span>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          Bước {currentIndex + 1}/{steps.length}
        </span>
      </div>
      <ol className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((step, index) => {
          const isCurrent = index === currentIndex;
          const isDone = step.complete ?? index < currentIndex;
          const barClass = cn(
            'block h-1 w-full rounded-full transition-colors duration-200',
            isCurrent ? 'bg-foreground' : isDone ? 'bg-foreground/45' : 'bg-border',
          );
          return (
            <li key={step.id} aria-current={isCurrent ? 'step' : undefined}>
              {onSelectStep ? (
                <button
                  type="button"
                  onClick={() => onSelectStep(index)}
                  aria-label={`Bước ${index + 1}: ${step.label}`}
                  className="group flex min-h-11 w-full flex-col justify-center gap-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <span className={barClass} />
                  <span className="hidden items-center gap-1 truncate text-xs font-medium text-muted-foreground group-hover:text-foreground sm:flex">
                    {isDone && <Check className="size-3 shrink-0 text-foreground" />}
                    <span className={cn('truncate', isCurrent && 'font-semibold text-foreground')}>
                      {step.label}
                    </span>
                  </span>
                </button>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <span className={barClass} />
                  <span
                    className={cn(
                      'hidden truncate text-xs text-muted-foreground sm:block',
                      isCurrent && 'font-semibold text-foreground',
                    )}
                  >
                    {step.label}
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export { Stepper };
