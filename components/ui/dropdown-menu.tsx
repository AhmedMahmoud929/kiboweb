'use client';
import { DropdownMenu as MenuPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const DropdownMenu = (props: ComponentProps<typeof MenuPrimitive.Root>) => <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
export const DropdownMenuTrigger = (props: ComponentProps<typeof MenuPrimitive.Trigger>) => <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
export const DropdownMenuContent = ({ className, sideOffset = 6, ...props }: ComponentProps<typeof MenuPrimitive.Content>) => (
  <MenuPrimitive.Portal>
    <MenuPrimitive.Content data-slot="dropdown-menu-content" data-layer="" sideOffset={sideOffset} collisionPadding={12} className={cn('menu min-w-56 p-1.5', className)} {...props} />
  </MenuPrimitive.Portal>
);
export const DropdownMenuItem = ({ className, ...props }: ComponentProps<typeof MenuPrimitive.Item>) => <MenuPrimitive.Item data-slot="dropdown-menu-item" className={cn('menu-item justify-start!', className)} {...props} />;
export const DropdownMenuRadioGroup = (props: ComponentProps<typeof MenuPrimitive.RadioGroup>) => <MenuPrimitive.RadioGroup data-slot="dropdown-menu-radio-group" {...props} />;
export const DropdownMenuRadioItem = ({ className, ...props }: ComponentProps<typeof MenuPrimitive.RadioItem>) => <MenuPrimitive.RadioItem data-slot="dropdown-menu-radio-item" className={cn('menu-item', className)} {...props} />;
export const DropdownMenuLabel = ({ className, ...props }: ComponentProps<typeof MenuPrimitive.Label>) => <MenuPrimitive.Label data-slot="dropdown-menu-label" className={cn('menu-label', className)} {...props} />;
export const DropdownMenuSeparator = ({ className, ...props }: ComponentProps<typeof MenuPrimitive.Separator>) => <MenuPrimitive.Separator data-slot="dropdown-menu-separator" className={cn('menu-line', className)} {...props} />;
