import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Textarea = ({ className, ...props }: ComponentProps<'textarea'>) => <textarea data-slot="textarea" className={cn('field', className)} {...props} />;
