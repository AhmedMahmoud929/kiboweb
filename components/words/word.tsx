'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import type { CardData, Said, Strength } from '@/lib/contract';
import { frameText, isFrame } from '@/lib/core/frame';
import { headword } from '@/lib/core/term';
import { plain } from '@/lib/core/answers';
import { tongueOf } from '@/lib/languages';
import { Frame } from '../frame';
import { Icon } from '../icon';
import { KindTag } from '../kind';
import { PhotoDialog } from '../photo-dialog';
import { Scene } from '../scene';
import { Moment, Sentence, Told } from '../sentence';
import { useShell } from '../shell';
import { FactLink, TypeBadge } from './fact-badge';
import { STRENGTH_NAMES, StrengthBar } from './strength';
import { fullMeaning, Hear, homeMeaning, Key, Mixed, Modal, Own, own } from '../common';

export function WordPage({ id, data, reps, paused, strength, facts, about, said }: { id: string; data: CardData; reps: number; paused: boolean; strength: Strength; facts: [string, string][]; about: [string, string][]; said: (Said & { when: string })[] }) {
  const router = useRouter();
  const { toast } = useShell();
  const [open, setOpen] = useState<'edit' | 'photo' | 'delete' | null>(null);
  const name = headword(frameText(data.term), data.facts?.type ?? data.pos, data.learning);
  const [broken, setBroken] = useState('');
  const close = () => setOpen(null);
  const saved = () => { close(); router.refresh(); };
  if (open === 'edit') return <main className="wrap"><div className="wd"><Edit id={id} data={data} onCancel={close} onDone={saved} /></div></main>;

  const photo = <Button type="button" variant="secondary" className="chg" onClick={() => setOpen('photo')}><Icon name="photo" />{data.image ? 'Change photo' : 'Add a photo'}</Button>;
  const caption = <div className="cap own" {...own(data.native)}><Told text={fullMeaning(data)} card={data} known={homeMeaning(data)} /></div>;
  const pause = (on: boolean) => void api('PATCH', `cards/${id}`, { paused: on }).then(() => {
    router.refresh();
    toast(on ? `“${name}” stays out of your reviews.` : `“${name}” is back in your reviews.`, { label: 'Undo', run: () => pause(!on) });
  }, (e: unknown) => toast(messageOf(e)));
  const remove = () => api('DELETE', `cards/${id}`).then(() => { router.push('/words'); toast(`“${name}” deleted`); }, (e: unknown) => { close(); toast(messageOf(e)); });
  return (
    <main className="wrap">
      <div className="wd">
        <Link className={buttonVariants({ variant: 'ghost', className: 'mb-3 -ml-3.5' })} href="/words"><Icon name="left" />My words</Link>
        {data.image && broken !== data.image.url
          ? <Scene image={data.image} alt={data.image.alt || `Photo for ${data.term}`} onBroken={() => setBroken(data.image?.url ?? '')}>{photo}{caption}</Scene>
          : !isFrame(data.term) && <div className="scene"><span className="ph none" />{photo}{caption}</div>}
        <div className="ttl">
          <h1 lang={data.learning} className={isFrame(data.term) ? 'frame' : undefined}><Frame term={isFrame(data.term) ? data.term : name} /></h1><Hear learning={data.learning} text={name} label={`Hear ${name}`} />{data.ipa && <span className="muted" lang={data.learning}>{data.ipa}</span>}
          <div className="r"><Button type="button" variant="ghost" onClick={() => pause(!paused)}><Icon name={paused ? 'play' : 'pause'} />{paused ? 'Start reviews' : 'Pause reviews'}</Button><Button type="button" variant="ghost" onClick={() => setOpen('edit')}><Icon name="edit" />Edit</Button><Button type="button" variant="ghost" onClick={() => setOpen('delete')}><Icon name="trash" />Delete</Button></div>
        </div>
        {!isFrame(data.term) && <div className="tags large mt-3">{data.facts ? <><FactLink by="type" value={data.facts.type} /><FactLink by="cefr" value={data.facts.cefr} /><FactLink by="topic" value={data.facts.topic} /></> : data.pos && <TypeBadge pos={data.pos} />}</div>}
        {isFrame(data.term) && !data.image && <Own native={data.native} known={homeMeaning(data)} className="mt-3 text-xl">{fullMeaning(data)}</Own>}
        <div className="two">
          <div>
            <section><h2>Example</h2><p className="exs"><Sentence text={data.example} learning={data.learning} /><Hear text={plain(data.example)} learning={data.learning} /></p></section>
            <section className="mt-8"><h2>Questions</h2><ul className="rows sits">{data.situations.map((s) => <li key={s.ask.native}><Own native={tongueOf(s.ask.native, data)}><KindTag situation={s} data={data} /><Moment situation={s} data={data} /></Own><div className="exs"><Sentence text={s.answer} learning={data.learning} /><Hear text={plain(s.answer)} learning={data.learning} /></div></li>)}</ul></section>
            {said.length > 0 && (
              <section className="mt-8"><h2>What you said</h2>
                <ul className="rows saids">{said.map((s) => <li key={s.at}><span className="sm muted">{s.when}</span><div lang={data.learning} dir="ltr"><p className={s.better ? 'muted' : undefined}>{!s.better && <Icon name="check" />}{s.answer}</p>{s.better && <p><Icon name="right" /><span className="sr">Better:</span>{plain(s.better)}</p>}</div></li>)}</ul>
              </section>
            )}
            {data.tip && <section className="mt-8"><h2>Good to know</h2><Own native={data.native} className="text-xl"><Mixed text={data.tip} card={data} /></Own></section>}
          </div>
          <div>
            <section><h2>Reviews</h2><p className="strong"><StrengthBar is={strength} bare />{STRENGTH_NAMES[strength]}</p><Facts rows={facts} /><Link className={buttonVariants({ variant: 'secondary', className: 'mt-5 w-full' })} href={`/review?one=${id}`} prefetch={false}><Icon name="speaking" />{isFrame(data.term) ? 'Practise this structure' : 'Practise this word'}</Link></section>
            {about.length > 0 && <section className="mt-8"><h2>About the word</h2><Facts rows={about} /></section>}
          </div>
        </div>
      </div>
      {open === 'photo' && <PhotoDialog id={id} data={data} onClose={close} onChanged={saved} />}
      {open === 'delete' && (
        <Modal alert title={`Delete “${name}”?`} onClose={close}>
          <p className="muted mt-2">{reps ? `Its card and ${count(reps, 'review')} will be gone.` : 'Its card will be gone.'} This can’t be undone.</p>
          <div className="acts"><Button type="button" variant="secondary" data-first="" onClick={close}>Keep it</Button><Button type="button" variant="destructive" onClick={remove}>Delete {isFrame(data.term) ? 'structure' : 'word'}</Button></div>
        </Modal>
      )}
    </main>
  );
}

const Facts = ({ rows }: { rows: [string, string][] }) => <dl className="rows fact">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;

/** `inList`: it opened in the place of a card, below the title of the page. */
export function Edit({ id, data, onCancel, onDone, inList }: { id: string; data: CardData; onCancel: () => void; onDone: () => void; inList?: boolean }) {
  const Title = inList ? 'h2' : 'h1';
  const [meaning, setMeaning] = useState(fullMeaning(data));
  const [example, setExample] = useState(plain(data.example));
  const [situations, setSituations] = useState(data.situations.map((s) => ({ text: `${s.ask.native} ${s.task}`, answer: plain(s.answer) })));
  const [error, setError] = useState('');
  const change = (i: number, patch: Partial<{ text: string; answer: string }>) => setSituations(situations.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const save = async () => {
    const [, short = meaning, rest = short] = /^([^:]+):\s*(.+)$/s.exec(meaning) ?? [];
    await api('PATCH', `cards/${id}`, { short: short.trim(), meaning: rest.trim(), example, situations }).then(onDone, (e: unknown) => setError(messageOf(e)));
  };
  const [first] = useState(() => JSON.stringify([meaning, example, situations]));
  const [asking, setAsking] = useState(false);
  const leave = () => (JSON.stringify([meaning, example, situations]) === first ? onCancel() : setAsking(true));
  useKeys({ Escape: leave, 'Ctrl+Enter': save });
  return (
    <div className="ed" data-not-study="">
      <Title className={inList ? 'text-2xl' : undefined}>Edit “{frameText(data.term)}”</Title>
      <div><Label htmlFor="meaning">Meaning</Label><Input className="own" id="meaning" {...own(data.native)} autoFocus value={meaning} onChange={(e) => setMeaning(e.target.value)} /></div>
      <div><Label htmlFor="example">Example</Label><Textarea id="example" rows={2} lang={data.learning} value={example} onChange={(e) => setExample(e.target.value)} /></div>
      {situations.map((s, i) => (
        <div key={i} className="grid gap-3">
          <div><Label htmlFor={`s${i}`}>Question {i + 1}</Label><Textarea className="own" id={`s${i}`} rows={2} {...own(tongueOf(s.text, data))} value={s.text} onChange={(e) => change(i, { text: e.target.value })} /></div>
          <div><Label htmlFor={`a${i}`}>One good answer</Label><Textarea id={`a${i}`} rows={1} lang={data.learning} value={s.answer} onChange={(e) => change(i, { answer: e.target.value })} /></div>
        </div>
      ))}
      {error && <p className="sm err" role="alert">{error}</p>}
      <div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={leave}>Cancel<Key>Esc</Key></Button><Button type="button" onClick={save}>Save<Key>Ctrl Enter</Key></Button></div>
      {asking && (
        <Modal alert title="Leave without saving?" onClose={() => setAsking(false)}>
          <p className="muted mt-2">What you changed here will be lost.</p>
          <div className="acts"><Button type="button" variant="secondary" data-first="" onClick={() => setAsking(false)}>Keep editing</Button><Button type="button" variant="destructive" onClick={onCancel}>Leave</Button></div>
        </Modal>
      )}
    </div>
  );
}
