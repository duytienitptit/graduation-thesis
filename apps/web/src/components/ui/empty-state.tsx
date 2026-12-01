import * as React from 'react';
import { cn } from '@/lib/utils';

function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        'flex flex-col items-start justify-between gap-5 rounded-md border border-border bg-surface-subtle p-6 sm:flex-row sm:items-center sm:p-8',
        className,
      )}
    >
      <div className="max-w-xl">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{title}</h2>
        {description && (
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export { EmptyState };
