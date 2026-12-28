import { useEffect, useLayoutEffect } from 'react';
import type { SongCard } from '@/lib/contract';
import { tintOf, type Tint } from '@/lib/core/color';
import { imageOf, toneOf } from './cover';

/** The hues of the covers without a picture, in the order of their tones in studio.css. */
const TONE_HUES = [165, 262, 75, 320, 205];
const SIDE = 40;
const known = new Map<string, Tint | null>();
const useBefore = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const wear = (tint: Tint) => {
  document.documentElement.style.setProperty('--song-h', String(tint.h));
  document.documentElement.style.setProperty('--song-c', String(tint.c));
};
async function look(url: string): Promise<Tint | null> {
  const image = new Image();
  // A picture of another site can only be looked at if that site allows it.
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const draw = canvas.getContext('2d', { willReadFrequently: true });
  if (!draw) return null;
  draw.drawImage(image, 0, 0, SIDE, SIDE);
  return tintOf(draw.getImageData(0, 0, SIDE, SIDE).data);
}

/** Gives the page the colour of the cover. The colours themselves are in song-color.css. */
export function useTint(song: Pick<SongCard, 'title' | 'cover' | 'video'>) {
  const url = imageOf(song);
  const hue = TONE_HUES[toneOf(song.title)] ?? 165;
  useBefore(() => {
    let here = true;
    const plain: Tint = { h: hue, c: 0.07 };
    if (!url) { wear(plain); return; }
    const seen = known.get(url);
    if (seen !== undefined) { wear(seen ?? { h: hue, c: 0.015 }); return; }
    wear(plain);
    look(url).then((tint) => { known.set(url, tint); if (here) wear(tint ?? { h: hue, c: 0.015 }); }, () => {});
    return () => { here = false; };
  }, [url, hue]);
}
