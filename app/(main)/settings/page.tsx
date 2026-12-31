import type { Metadata } from 'next';
import { SettingsPage } from '@/components/settings/settings';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Settings' };
export default async function Page() { return <SettingsPage profiles={(await app()).store.profiles.list()} initial={(await app()).store.settings()} keys={(await app()).keys()} installed={(await app()).installed()} stories={(await app()).store.stories.chosen()} />; }
