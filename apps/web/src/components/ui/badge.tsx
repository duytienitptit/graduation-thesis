import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-sans text-xs font-semibold leading-snug whitespace-nowrap tabular-nums',
  {
    variants: {
      tone: {
        neutral: 'border-status-neutral-border bg-status-neutral-bg text-status-neutral-fg',
        pending: 'border-status-pending-border bg-status-pending-bg text-status-pending-fg',
        active: 'border-status-active-border bg-status-active-bg text-status-active-fg',
        success: 'border-status-success-border bg-status-success-bg text-status-success-fg',
        danger: 'border-status-danger-border bg-status-danger-bg text-status-danger-fg',
        solid: 'border-transparent bg-foreground text-background',
        signal: 'border-transparent bg-signal text-signal-foreground',
      },
    },
    defaultVariants: {
      tone: 'neutral',
    },
  },
);

function Badge({
  className,
  tone,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ tone, className }))}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
