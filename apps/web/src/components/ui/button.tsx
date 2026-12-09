import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'group/button inline-flex shrink-0 items-center justify-center rounded-full border font-sans text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out-expo)] outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:not-aria-[haspopup]:scale-[0.99] disabled:pointer-events-none disabled:opacity-45 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/25 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-4',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground hover:bg-[#3a3a3c]',
        secondary: 'border-transparent bg-surface-subtle text-foreground hover:bg-[#e5e5e5]',
        outline:
          'border-border-strong bg-background text-foreground hover:border-foreground aria-expanded:bg-surface-subtle',
        ghost:
          'border-transparent text-foreground hover:bg-surface-subtle aria-expanded:bg-surface-subtle',
        destructive:
          'border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive',
        signal:
          'border-transparent bg-signal text-signal-foreground hover:bg-signal/90 focus-visible:ring-signal',
        link: 'h-auto min-h-0 rounded-xs border-transparent px-0 py-0 text-foreground underline underline-offset-4 hover:text-muted-foreground',
      },
      size: {
        default: 'h-10 max-sm:min-h-11 gap-2 px-5',
        xs: 'h-8 max-sm:min-h-11 gap-1.5 px-3.5 text-xs [&_svg:not([class*="size-"])]:size-3.5',
        sm: 'h-9 max-sm:min-h-11 gap-1.5 px-4 text-sm [&_svg:not([class*="size-"])]:size-3.5',
        lg: 'h-10 sm:h-10 max-sm:min-h-11 gap-2 px-5.5 text-base font-medium',
        icon: 'size-10 max-sm:size-11',
        'icon-xs': 'size-8 max-sm:size-11 [&_svg:not([class*="size-"])]:size-3.5',
        'icon-sm': 'size-9 max-sm:size-11',
        'icon-lg': 'size-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
