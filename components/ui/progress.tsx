'use client';
import { Progress as ProgressPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Progress = ({ className, value, max = 100, ...props }: ComponentProps<typeof ProgressPrimitive.Root>) => (
  <ProgressPrimitive.Root data-slot="progress" className={cn('bar', className)} value={value ?? null} max={max || 1} {...props}>
    <ProgressPrimitive.Indicator asChild><i style={{ width: `${Math.min(100, ((value ?? 0) / (max || 1)) * 100)}%` }} /></ProgressPrimitive.Indicator>
  </ProgressPrimitive.Root>
);
