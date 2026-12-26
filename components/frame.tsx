import { frameParts, isFrame } from '@/lib/core/frame';

/** A structure with its slots drawn as gaps to fill. A plain word stays as it is. */
export function Frame({ term }: { term: string }) {
  if (!isFrame(term)) return term;
  const parts = frameParts(term);
  // A comma after a gap stays on its line.
  const comma = (text: string | undefined) => /^[,;:.!?]/.exec(text ?? '')?.[0] ?? '';
  return parts.map(({ text, slot }, i) => (slot
    ? <span key={i} className="whitespace-nowrap"><span className="slot">{text}</span>{comma(parts[i + 1]?.slot ? '' : parts[i + 1]?.text)}</span>
    : i > 0 ? text.slice(comma(text).length) : text));
}
