import type { Kind } from '@/lib/contract';

const KINDS: { kind: Kind; name: string; about: string }[] = [
  { kind: 'new', name: 'New', about: 'Words you never reviewed' },
  { kind: 'learn', name: 'Learn', about: 'Words you forgot the last time' },
  { kind: 'due', name: 'Due', about: 'Words to review again' },
];

/** Cards by kind, with the names, the order and the colors of Anki. `now` is the kind of the card on the screen. */
export function Counts({ of, now }: { of: Record<Kind, number>; now?: Kind }) {
  return (
    <dl className="counts">
      {KINDS.map(({ kind, name, about }) => (
        <div key={kind} className={of[kind] ? `k-${kind}` : undefined} title={about} aria-current={kind === now || undefined}>
          <dt>{name}</dt>
          {/* A new key plays the change again. */}
          <dd className="num"><span key={of[kind]}>{of[kind]}</span></dd>
        </div>
      ))}
    </dl>
  );
}
