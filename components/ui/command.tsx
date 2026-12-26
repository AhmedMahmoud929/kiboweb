'use client';
import { Command as CommandPrimitive } from 'cmdk';
import type { ComponentProps } from 'react';
import { Icon } from '@/components/icon';
import { cn } from '@/lib/utils';

export const Command = ({ className, ...props }: ComponentProps<typeof CommandPrimitive>) => <CommandPrimitive data-slot="command" className={cn('flex flex-col overflow-hidden', className)} {...props} />;
export const CommandInput = ({ className, ...props }: ComponentProps<typeof CommandPrimitive.Input>) => (
  <div data-slot="command-input-wrapper" className="flex items-center gap-2.5 border-b border-border px-4 text-muted-foreground">
    <Icon name="search" />
    <CommandPrimitive.Input data-slot="command-input" className={cn('h-12 w-full border-0 bg-transparent text-foreground outline-none placeholder:text-muted-foreground', className)} {...props} />
  </div>
);
export const CommandList = ({ className, ...props }: ComponentProps<typeof CommandPrimitive.List>) => <CommandPrimitive.List data-slot="command-list" className={cn('max-h-80 overflow-y-auto overscroll-contain p-1.5', className)} {...props} />;
export const CommandEmpty = (props: ComponentProps<typeof CommandPrimitive.Empty>) => <CommandPrimitive.Empty data-slot="command-empty" className="px-3 py-5 text-center text-sm text-muted-foreground" {...props} />;
export const CommandItem = ({ className, ...props }: ComponentProps<typeof CommandPrimitive.Item>) => <CommandPrimitive.Item data-slot="command-item" className={cn('menu-item', className)} {...props} />;
