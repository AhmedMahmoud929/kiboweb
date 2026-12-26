'use client';
import { Slider as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

// The looks are in app/styles/kit.css.
export const Slider = ({ className, 'aria-label': label, 'aria-valuetext': text, ...props }: ComponentProps<typeof Primitive.Root> & { 'aria-valuetext'?: string }) => (
  <Primitive.Root data-slot="slider" className={cn('slider', className)} {...props}>
    <Primitive.Track data-slot="slider-track"><Primitive.Range data-slot="slider-range" /></Primitive.Track>
    <Primitive.Thumb data-slot="slider-thumb" aria-label={label} aria-valuetext={text} />
  </Primitive.Root>
);
