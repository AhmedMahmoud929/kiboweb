import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** A small label. What it is about gives it its color: see app/styles/badges.css. */
export const Badge = ({ className, ...props }: ComponentProps<'span'>) => <span data-slot="badge" className={cn('badge', className)} {...props} />;
