'use client';
import { useState, type ReactNode } from 'react';
import type { CardImage } from '@/lib/contract';

/** A photo with a box over its lower edge. The photo keeps its place while it loads. */
export function Scene({ image, alt, small, children, onBroken }: { image: Pick<CardImage, 'url'>; alt: string; small?: boolean; children?: ReactNode; onBroken?: () => void }) {
  const [loaded, setLoaded] = useState('');
  // YouTube answers with a tiny grey picture when it has none.
  const arrived = (el: HTMLImageElement) => (el.naturalWidth <= 120 && onBroken ? onBroken() : setLoaded(image.url));
  return (
    <div className={small ? 'scene small' : 'scene'}>
      {loaded !== image.url && <span className="ph sk" aria-hidden="true" />}
      <img key={image.url} src={image.url} alt={alt} hidden={loaded !== image.url} onError={onBroken}
        ref={(el) => { if (el?.complete && el.naturalWidth && loaded !== image.url) arrived(el); }} onLoad={(e) => arrived(e.currentTarget)} />
      {children}
    </div>
  );
}
