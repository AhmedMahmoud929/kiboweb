import type { Heard } from '@/lib/contract';
import { mixedSounds } from '@/lib/core/heard';
import type { Learning } from '@/lib/languages';

/** Words that were most likely heard wrong, by the microphone or because two sounds were said alike. They are no mistakes, so they are only mentioned. */
export function MisheardWords({ words, learning }: { words: Heard[] | undefined; learning: Learning }) {
  if (!words?.length) return null;
  return <div className="misheard sm muted">{words.map((word) => <Word key={word.from} word={word} learning={learning} />)}</div>;
}

function Word({ word, learning }: { word: Heard; learning: Learning }) {
  const mixed = mixedSounds(word);
  return (
    <p>
      Maybe you meant <strong lang={learning}>{word.to}</strong>, but “<span lang={learning}>{word.from}</span>” was heard. It isn’t counted as a mistake.
      {mixed && <> Listen for <strong>{mixed.said}</strong> and {mixed.heard}: {mixed.said} is said {mixed.voiced ? 'with your voice' : 'with air only'}.</>}
    </p>
  );
}
