import { cn } from '@/lib/utils';

export interface StepItem {
  id: string;
  label: string;
  complete?: boolean;
}

function Stepper({
  steps,
  currentIndex,
  className,
}: {
  steps: StepItem[];
  currentIndex: number;
  className?: string;
}) {
  return (
    <nav aria-label="Các bước thực hiện" className={cn('w-full', className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-foreground">{steps[currentIndex]?.label}</span>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          Bước {currentIndex + 1}/{steps.length}
        </span>
      </div>
      <ol
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      >
        {steps.map((step, index) => {
          const isCurrent = index === currentIndex;
          const isDone = step.complete ?? index < currentIndex;
          const barClass = cn(
            'block h-1 w-full rounded-full transition-colors duration-200',
            isCurrent ? 'bg-foreground' : isDone ? 'bg-foreground/45' : 'bg-border',
          );
          return (
            <li key={step.id} aria-current={isCurrent ? 'step' : undefined}>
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
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export { Stepper };
