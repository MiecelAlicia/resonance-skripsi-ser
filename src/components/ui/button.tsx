// shadcn/ui Button pattern: local, variant-based component using Radix Slot and CVA.
// Resonance keeps its existing CSS variants to preserve its approved visual design.
import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
const buttonVariants = cva('', {
  variants: { variant: { default: 'button primary', secondary: 'button secondary', outline: 'button outline', ghost: 'text-button', raw: '' } },
  defaultVariants: { variant: 'default' },
});
export const Button = React.forwardRef<HTMLButtonElement, React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }>(
  ({ className, variant, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp ref={ref} className={twMerge(clsx(buttonVariants({ variant }), className))} {...props} />;
  }
);
Button.displayName = 'Button';
