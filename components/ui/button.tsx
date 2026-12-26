import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

// The looks are in app/styles/kit.css, so a style file can place a button without repeating them.
export const buttonVariants = cva('btn', {
  variants: {
    variant: { default: 'pri', secondary: '', ghost: 'ghost', destructive: 'danger' },
    size: { default: '', lg: 'big', icon: 'icon' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});

export function Button({ className, variant, size, asChild = false, ...props }: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'button';
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
