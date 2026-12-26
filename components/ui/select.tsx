'use client';
import { Select as SelectPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { Icon } from '@/components/icon';
import { cn } from '@/lib/utils';

export const Select = (props: ComponentProps<typeof SelectPrimitive.Root>) => <SelectPrimitive.Root data-slot="select" {...props} />;
export const SelectValue = (props: ComponentProps<typeof SelectPrimitive.Value>) => <SelectPrimitive.Value data-slot="select-value" {...props} />;
export const SelectGroup = (props: ComponentProps<typeof SelectPrimitive.Group>) => <SelectPrimitive.Group data-slot="select-group" {...props} />;

export function SelectTrigger({ className, children, ...props }: ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger data-slot="select-trigger" className={cn('field picker', className)} {...props}>
      {children}
      <SelectPrimitive.Icon asChild><span className="text-muted-foreground"><Icon name="down" /></span></SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export function SelectContent({ className, children, position = 'popper', ...props }: ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content data-slot="select-content" data-layer="" position={position} sideOffset={6} collisionPadding={12} className={cn('menu min-w-(--radix-select-trigger-width)', className)} {...props}>
        <SelectPrimitive.Viewport className="max-h-[min(30rem,var(--radix-select-content-available-height))] p-1.5">{children}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

export const SelectLabel = ({ className, ...props }: ComponentProps<typeof SelectPrimitive.Label>) => <SelectPrimitive.Label data-slot="select-label" className={cn('menu-label', className)} {...props} />;

/** `side` is shown at the end of the row in the list, not in the closed field. */
export function SelectItem({ className, children, side, ...props }: ComponentProps<typeof SelectPrimitive.Item> & { side?: string | undefined }) {
  return (
    <SelectPrimitive.Item data-slot="select-item" className={cn('menu-item', className)} {...props}>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <span className="end">{side}<SelectPrimitive.ItemIndicator><Icon name="check" /></SelectPrimitive.ItemIndicator></span>
    </SelectPrimitive.Item>
  );
}
