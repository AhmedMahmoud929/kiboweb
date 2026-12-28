'use client';
import { useState } from 'react';

const COLORS = ['#14513F', '#5FA98C', '#FFDF6B', '#B4582A', '#2C3F8F', '#CBE3D8'];
const PIECES = 90;
const SPARKS = 26;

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

/** A small burst out of the thing it stands in, for one right answer. */
export function Burst() {
  const [pieces] = useState(() => Array.from({ length: SPARKS }, (_, i) => {
    const angle = ((i + Math.random()) / SPARKS) * 2 * Math.PI;
    const far = 60 + Math.random() * 90;
    return {
      '--x': `${Math.cos(angle) * far * 1.3}px`, '--y': `${Math.sin(angle) * far - 30}px`, '--turn': `${(Math.random() - 0.5) * 900}deg`,
      background: COLORS[i % COLORS.length], width: 6 + Math.random() * 4, height: i % 3 ? 11 : 7, borderRadius: i % 3 ? 2 : 8,
      animationDuration: `${800 + Math.random() * 500}ms`,
    };
  }));
  return <span className="burst" aria-hidden="true">{pieces.map((style, i) => <i key={i} style={style} />)}</span>;
}
