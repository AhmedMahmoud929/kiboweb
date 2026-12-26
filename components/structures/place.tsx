'use client';
import { useState, type ReactNode } from 'react';
import { Scene } from '../scene';

/** The marked words of a sentence in the caption's yellow. */
export const Lit = ({ text }: { text: string }) => text.split('*').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));

/** A scene that goes on to the next picture when one does not arrive. */
export function Place({ pictures, small, children }: { pictures: string[]; small?: boolean; children?: ReactNode }) {
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const url = pictures.find((p) => !broken.has(p)) ?? '';
  return <Scene image={{ url }} alt="" small={small ?? false} onBroken={() => setBroken(new Set([...broken, url]))}>{children}</Scene>;
}
