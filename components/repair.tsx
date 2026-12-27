import type { Part } from '@/lib/contract';
import { diffWords } from '@/lib/core/diff';
import { Icon } from './icon';

/** A sentence with its corrections in it: what was wrong on calm red, what is right on calm green. The line through the wrong part is for who can't tell the two apart. */
export const Repair = ({ parts }: { parts: Part[] }) => (
  <>{parts.map((p, i) => <span key={i}>{i > 0 && ' '}{p.k === 'cut' ? <del className="wrong">{p.t}</del> : p.k === 'added' ? <ins className="right">{p.t}</ins> : p.t}</span>)}</>
);

/** "such poverty places → such poor places", with only the words that changed in color. */
export function Change({ from, to }: { from: string; to: string }) {
  const parts = diffWords(from, to);
  return (
    <>
      <span><Repair parts={parts.filter((p) => p.k !== 'added')} /></span>
      <span className="becomes"><Icon name="right" /><span className="sr">becomes</span><span><Repair parts={parts.filter((p) => p.k !== 'cut')} /></span></span>
    </>
  );
}
