'use client';
import type { Lesson } from '@/lib/contract';
import { plain } from '@/lib/core/answers';
import { tongueOf } from '@/lib/languages';
import { fullMeaning, Hear, homeMeaning, Mixed, own, Own } from '../common';
import { Frame } from '../frame';
import { Icon } from '../icon';
import { Sentence } from '../sentence';
import { StructureTags, WorthWhy } from '../words/worth';

/** Everything about a structure: what it says, when and how to use it, its usual mistake and examples. */
export function LessonBody({ lesson: { card, when, how, trap, examples, levelUp, cefr, worth } }: { lesson: Lesson }) {
  const { learning, native } = card;
  /** Heading and text run the same way. */
  const told = (title: string, text: string) => <section {...own(tongueOf(text, card))}><h3>{title}</h3><Own native={native}><Mixed text={text} card={card} /></Own></section>;
  return (
    <div className="ls">
      <div>
        <StructureTags cefr={cefr} worth={worth} />
        <Own native={native} known={homeMeaning(card)} className="gloss">{fullMeaning(card)}</Own>
        {worth && <WorthWhy worth={worth} native={native} learning={learning} />}
      </div>
      <div className="usage-two">{told('When to say it', when)}{told('What goes in the gaps', how)}</div>
      {trap && (
        <section>
          <h3>A usual mistake</h3>
          <div className="trap" lang={learning} dir="ltr">
            <p className="no"><Icon name="x" /><span className="sr">Wrong:</span>{trap.wrong}</p>
            <p className="yes"><Icon name="check" /><span className="sr">Right:</span>{trap.right}</p>
          </div>
          <Own native={native}><Mixed text={trap.why} card={card} /></Own>
        </section>
      )}
      <section>
        <h3>Examples</h3>
        {examples.map((e) => <p key={e} className="ex"><Sentence text={e} learning={learning} /><Hear text={plain(e)} learning={learning} /></p>)}
      </section>
      {levelUp && <section><h3>Another way, for later</h3><p lang={learning} dir="ltr"><Frame term={levelUp} /></p></section>}
    </div>
  );
}
