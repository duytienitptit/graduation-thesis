import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export function ErrorNote({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'mt-4 flex items-start gap-2.5 rounded-md border border-status-danger-border bg-status-danger-bg px-3.5 py-2.5 text-sm font-medium text-status-danger-fg',
        className,
      )}
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
