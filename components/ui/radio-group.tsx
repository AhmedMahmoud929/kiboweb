'use client';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const RadioGroup = ({ className, ...props }: ComponentProps<typeof RadioGroupPrimitive.Root>) => <RadioGroupPrimitive.Root data-slot="radio-group" className={cn('grid gap-3', className)} {...props} />;

/** A whole card that can be chosen, instead of a small circle beside a label. */
export const RadioCard = ({ className, children, ...props }: ComponentProps<typeof RadioGroupPrimitive.Item>) => (
  <RadioGroupPrimitive.Item data-slot="radio-card" className={cn('choice', className)} {...props}>{children}</RadioGroupPrimitive.Item>
);
