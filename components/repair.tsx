import type { Part } from '@/lib/contract';
import { diffWords } from '@/lib/core/diff';
import type { Learning } from '@/lib/languages';
import { Icon } from './icon';
import { Sentence } from './sentence';

/** A sentence with its corrections in it: what was wrong on calm red, what is right on calm green. The line through the wrong part is for who can't tell the two apart. */
export const Repair = ({ parts, within, learning }: { parts: Part[]; /** The whole right sentence: the words that stay in it can then be tapped. */ within?: string; learning?: Learning }) => {
  const told = (text: string) => (within && learning ? <Sentence bare text={text} learning={learning} within={within} /> : text);
  return <>{parts.map((p, i) => <span key={i}>{i > 0 && ' '}{p.k === 'cut' ? <del className="wrong">{p.t}</del> : p.k === 'added' ? <ins className="right">{told(p.t)}</ins> : told(p.t)}</span>)}</>;
};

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
