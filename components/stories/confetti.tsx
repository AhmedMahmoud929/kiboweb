'use client';
import { useState } from 'react';

const COLORS = ['#14513F', '#5FA98C', '#FFDF6B', '#B4582A', '#2C3F8F', '#CBE3D8'];
const PIECES = 90;

/** Thrown once from both lower corners. Not shown to people who asked for less motion. */
export function Confetti() {
  const [pieces] = useState(() => Array.from({ length: PIECES }, (_, i) => {
    const left = i % 2 === 0;
    const far = 8 + Math.random() * 62;
    return {
      side: left ? { left: 0 } : { right: 0 },
      '--x': `${left ? far : -far}vw`, '--up': `${-(35 + Math.random() * 60)}vh`, '--turn': `${(Math.random() - 0.5) * 1400}deg`,
      background: COLORS[i % COLORS.length], width: 7 + Math.random() * 6, height: i % 3 ? 14 : 8, borderRadius: i % 3 ? 2 : 8,
      animationDelay: `${Math.random() * 240}ms`, animationDuration: `${2200 + Math.random() * 1400}ms`,
    };
  }));
  return <div className="confetti" aria-hidden="true">{pieces.map(({ side, ...style }, i) => <i key={i} style={{ ...side, ...style }} />)}</div>;
}
