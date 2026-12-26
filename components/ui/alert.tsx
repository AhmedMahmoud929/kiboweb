import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Alert = ({ className, ...props }: ComponentProps<'div'>) => <div data-slot="alert" role="alert" className={cn('alert', className)} {...props} />;
export const AlertTitle = (props: ComponentProps<'strong'>) => <strong data-slot="alert-title" {...props} />;
export const AlertDescription = (props: ComponentProps<'div'>) => <div data-slot="alert-description" {...props} />;
