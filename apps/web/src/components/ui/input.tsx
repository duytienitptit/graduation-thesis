import * as React from 'react';
import { cn } from '@/lib/utils';

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(
  ({ className, type = 'text', ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      data-slot="input"
      className={cn(
        'h-11 w-full min-w-0 rounded-sm border border-border-strong bg-background px-3.5 py-2 font-sans text-[0.9375rem] leading-snug text-foreground transition-[border-color,box-shadow] duration-150 ease-[var(--ease-out-expo)] placeholder:text-[var(--placeholder)] focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-ring/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<'textarea'>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      data-slot="textarea"
      className={cn(
        'min-h-24 w-full min-w-0 resize-y rounded-sm border border-border-strong bg-background px-3.5 py-2.5 font-sans text-[0.9375rem] leading-relaxed text-foreground transition-[border-color,box-shadow] duration-150 ease-[var(--ease-out-expo)] placeholder:text-[var(--placeholder)] focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-ring/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

function FieldLabel({ className, ...props }: React.ComponentProps<'label'>) {
  return (
    <label
      data-slot="field-label"
      className={cn('flex flex-col gap-1.5 text-sm font-semibold text-foreground', className)}
      {...props}
    />
  );
}

function FieldError({ className, children, ...props }: React.ComponentProps<'p'>) {
  if (!children) return null;
  return (
    <p
      role="alert"
      data-slot="field-error"
      className={cn('text-xs font-medium text-destructive', className)}
      {...props}
    >
      {children}
    </p>
  );
}

export { Input, Textarea, FieldLabel, FieldError };
