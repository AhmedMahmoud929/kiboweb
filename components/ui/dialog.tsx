'use client';
import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Dialog = (props: ComponentProps<typeof DialogPrimitive.Root>) => <DialogPrimitive.Root data-slot="dialog" {...props} />;
export const DialogTitle = (props: ComponentProps<typeof DialogPrimitive.Title>) => <DialogPrimitive.Title data-slot="dialog-title" {...props} />;
export const DialogClose = (props: ComponentProps<typeof DialogPrimitive.Close>) => <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
/** Inside the overlay, so a tall dialog scrolls with the page behind it still. On a phone it comes up from the bottom. */
export const DialogContent = ({ className, ...props }: ComponentProps<typeof DialogPrimitive.Content>) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay data-slot="dialog-overlay" className="over" data-layer="">
      <DialogPrimitive.Content data-slot="dialog-content" className={cn('dlg', className)} aria-describedby={undefined} {...props} />
    </DialogPrimitive.Overlay>
  </DialogPrimitive.Portal>
);
