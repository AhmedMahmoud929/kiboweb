'use client';
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const ToggleGroup = ({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Root>) => <ToggleGroupPrimitive.Root data-slot="toggle-group" className={cn('seg', className)} {...props} />;
export const ToggleGroupItem = (props: ComponentProps<typeof ToggleGroupPrimitive.Item>) => <ToggleGroupPrimitive.Item data-slot="toggle-group-item" {...props} />;
