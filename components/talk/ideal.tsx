'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { canSpeak, hush, speakAll } from '@/lib/client/voice';
import type { TalkIdeal, TalkRow } from '@/lib/contract';
import { Hear, Mixed, Own } from '../common';
import { Icon } from '../icon';
import { SaidBefore } from '../said-before';
import { Sentence } from '../sentence';
import { useShell } from '../shell';
import { Face, speakerOf } from './parts';

/** The conversation as it should have gone, each line of the learner above the one they said. */
export function Ideal({ talk, ideal, failed, onAgain }: { talk: TalkRow; ideal: TalkIdeal | undefined; failed: boolean; onAgain: () => void }) {
  const { learning, native, scene } = talk;
  const { voice } = useShell();
  const [compare, setCompare] = useState(true);
  /** The line that is being read. */
  const [at, setAt] = useState<number | null>(null);
  const reading = useRef(false);
  const stop = () => { reading.current = false; hush(); setAt(null); };
  useEffect(() => () => { if (reading.current) hush(); }, []);
  if (!ideal)
    return failed
      ? <div className="ideal-wait"><p className="muted" role="status">The ideal conversation didn’t arrive.</p><Button type="button" variant="secondary" onClick={onAgain}><Icon name="retry" />Try again</Button></div>
      : <div className="ideal-wait" role="status"><span className="spin" /><p className="muted">Writing how it should have gone. About half a minute. You can look at your repairs meanwhile.</p></div>;
  const name = scene.partner?.name ?? 'Sam';
  const play = () => {
    if (at !== null) return stop();
    reading.current = true;
    // The learner's lines have the usual voice, so that the two are told apart.
    speakAll(ideal.turns.map((t) => t.text), voice, learning, (i) => { if (i === null) reading.current = false; setAt(i); }, (i) => (ideal.turns[i]?.by === 'them' ? speakerOf(scene) : undefined));
  };
  return (
    <section className="ideal" aria-label="Ideal conversation">
      <Own native={native} className="way"><Mixed text={ideal.way} card={talk} /></Own>
      <div className="row">
        {canSpeak() && <Button type="button" variant="secondary" onClick={play}><Icon name={at === null ? 'sound' : 'pause'} />{at === null ? 'Hear all of it' : 'Stop'}</Button>}
        <Button type="button" variant="ghost" aria-pressed={compare} onClick={() => setCompare(!compare)}>{compare ? 'Hide what I said' : 'Compare with what I said'}</Button>
      </div>
      <ol className="bubbles">
        {ideal.turns.map((t, i) => (
          <li key={i} className={`${t.by}${at === i ? ' now' : ''}`} ref={(li) => { if (li && at === i) li.scrollIntoView({ block: 'nearest' }); }}>
            {t.by === 'them' && <><Face name={name} /><span className="who">{name}</span></>}
            {t.by === 'me' && <span className="sr">You</span>}
            <p><SaidBefore value={ideal.turns[i - 1]?.text ?? ''}><Sentence text={t.text} learning={learning} /></SaidBefore></p>
            {t.by === 'me' && <Hear text={t.text} learning={learning} />}
            {t.by === 'me' && compare && (t.said || t.why) && (
              <div className="mine-was">
                {t.said && <p className="sm"><span className="muted">You said</span> <span lang={learning} dir="ltr">{t.said}</span></p>}
                {t.why && <Own native={native} className="sm muted"><Mixed text={t.why} card={talk} /></Own>}
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
