import type { Metadata } from 'next';
import { Widget } from '@/components/widget/widget';
import { app } from '@/lib/app';
import { widgetNow } from '@/lib/widget';

export const metadata: Metadata = { title: { absolute: 'KiboWeb widget' } };

/** The small window on the desktop. */
export default async function Page() {
  return <Widget initial={widgetNow((await app()))} />;
}
