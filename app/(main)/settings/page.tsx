import type { Metadata } from 'next';
import { SettingsPage } from '@/components/settings/settings';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Settings' };
export default function Page() { return <SettingsPage profiles={app().store.profiles.list()} initial={app().store.settings()} keys={app().keys()} installed={app().installed()} stories={app().store.stories.chosen()} />; }
