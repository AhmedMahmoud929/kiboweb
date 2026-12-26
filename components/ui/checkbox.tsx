'use client';
import { Checkbox as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

// The looks are in app/styles/kit.css.
export function Checkbox({ className, ...props }: ComponentProps<typeof Primitive.Root>) {
  return (
    <Primitive.Root data-slot="checkbox" className={cn('checkbox', className)} {...props}>
      <Primitive.Indicator data-slot="checkbox-indicator" asChild>
        <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
      </Primitive.Indicator>
    </Primitive.Root>
  );
}
