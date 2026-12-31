import type { Metadata } from 'next';
import { Fresh } from '@/components/common';
import { UsagePage } from '@/components/usage/usage';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'AI usage' };
export default async function Page() { return <><Fresh /><UsagePage usage={(await app()).store.usage()} /></>; }
