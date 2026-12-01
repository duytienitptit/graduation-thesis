import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const panelVariants = cva('rounded-md p-6 transition-colors', {
  variants: {
    tone: {
      default: 'border border-border bg-card text-card-foreground',
      subtle: 'border border-border bg-surface-subtle text-foreground',
      stone: 'bg-surface-stone text-foreground',
      inverse: 'bg-surface-inverse text-surface-inverse-foreground',
    },
    density: {
      default: 'p-6',
      compact: 'p-4',
      spacious: 'p-8 max-sm:p-5',
    },
  },
  defaultVariants: {
    tone: 'default',
    density: 'default',
  },
});

function Panel({
  className,
  tone,
  density,
  ...props
}: React.ComponentProps<'section'> & VariantProps<typeof panelVariants>) {
  return (
    <section
      data-slot="panel"
      className={cn(panelVariants({ tone, density, className }))}
      {...props}
    />
  );
}

function PanelHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="panel-header"
      className={cn('mb-4 flex flex-wrap items-start justify-between gap-3', className)}
      {...props}
    />
  );
}

function PanelTitle({ className, ...props }: React.ComponentProps<'h2'>) {
  return (
    <h2
      data-slot="panel-title"
      className={cn('text-lg font-semibold tracking-tight text-foreground', className)}
      {...props}
    />
  );
}

function PanelDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return (
    <p
      data-slot="panel-description"
      className={cn('mt-1 text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}

export { Panel, PanelHeader, PanelTitle, PanelDescription, panelVariants };
