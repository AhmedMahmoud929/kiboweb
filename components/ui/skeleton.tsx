import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Skeleton = ({ className, ...props }: ComponentProps<'span'>) => <span data-slot="skeleton" className={cn('sk', className)} {...props} />;
