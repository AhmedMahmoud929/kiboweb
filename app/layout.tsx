import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { Shell } from '@/components/shell';
import { StudyMeter } from '@/components/study-meter';
import { app } from '@/lib/app';
import { GROUND, readTheme, THEME_COOKIE } from '@/lib/theme';
import './globals.css';

export const metadata: Metadata = { title: { default: 'KiboWeb', template: '%s · KiboWeb' } };
const chosen = async () => readTheme((await cookies()).get(THEME_COOKIE)?.value);
export async function generateViewport(): Promise<Viewport> {
  const theme = await chosen();
  return {
    interactiveWidget: 'resizes-content',
    themeColor: theme === 'system' ? [{ media: '(prefers-color-scheme: light)', color: GROUND.light }, { media: '(prefers-color-scheme: dark)', color: GROUND.dark }] : GROUND[theme],
  };
}
export const dynamic = 'force-dynamic';

export default async function Layout({ children }: { children: ReactNode }) {
  const theme = await chosen();
  const { voice, sounds, learning, native, home } = app().store.settings();
  return (
    <html lang="en" dir="ltr" data-theme={theme}>
      <body><Shell initial={app().batch()} theme={theme} voice={voice} sounds={sounds} learning={learning} native={native} home={home}>{children}<StudyMeter initial={app().store.studyToday()} /></Shell></body>
    </html>
  );
}
