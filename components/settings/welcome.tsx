'use client';
import { useRouter } from 'next/navigation';
import { flushSync, preload } from 'react-dom';
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioCard, RadioGroup } from '@/components/ui/radio-group';
import type { TestResult } from '@/lib/app';
import { api, messageOf } from '@/lib/client/api';
import { count, duration } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import { MAX_WORDS, type Cefr, type ProviderId, type Settings, type SetupStep } from '@/lib/contract';
import { DAY_NEEDS } from '@/lib/core/streak';
import { anotherThan, LEARNING, LEARNING_INFO, NATIVE_INFO, type Learning, type Taught } from '@/lib/languages';
import { PROVIDER_INFO, type KeyName, type KeyState, type Problem } from '@/lib/providers';
import { Icon } from '../icon';
import { AddWords } from '../add/add-words';
import { Key, Logotype, Segmented, Trouble, own } from '../common';
import { useShell } from '../shell';
import { Daily, Hours, HOURS_A_LEVEL, LEVEL_NAMES, levelsAbove, type Models } from './fields';
import { ExplainsPicker, Flag, GeminiSteps, Logo, PROGRAMS, SERVICES, type Explains, type Installed } from './pickers';

type Open = Exclude<SetupStep, 'done'>;
/** The steps after the introduction. */
const STEPS: [Open, string][] = [['languages', 'Languages'], ['level', 'Level'], ['plan', 'Goal'], ['ai', 'AI'], ['photos', 'Photos'], ['words', 'Words']];
type Keys = Record<KeyName, KeyState>;

export function Welcome({ step: saved, installed, keys, settings: initial }: { step: Open; installed: Installed; keys: Keys; settings: Settings }) {
  const router = useRouter();
  const [step, setStep] = useState(saved);
  const [settings, setSettings] = useState(initial);
  const at = STEPS.findIndex(([s]) => s === step);
  const back = () => setStep(STEPS[at - 1]?.[0] ?? 'intro');
  const go = async (next: SetupStep) => {
    await api('POST', 'setup', { step: next });
    // The words step and the pages after it use what was just chosen.
    router.refresh();
    if (next === 'done') router.push('/');
    else { setStep(next); window.scrollTo(0, 0); }
  };
  const save = async (patch: Partial<Settings>, next: Open) => {
    setSettings((await api<{ settings: Settings }>('PATCH', 'settings', patch)).settings);
    await go(next);
  };
  if (step === 'intro') return <main className="fr greet"><Intro settings={settings} onSave={() => go('languages')} /></main>;
  return (
    // Each step starts with Kibo's first words again.
    <main key={step} className="fr">
      {step === 'languages' && <Languages settings={settings} onBack={back} onSave={(patch) => save(patch, 'level')} />}
      {step === 'level' && <Level settings={settings} onBack={back} onSave={(patch) => save(patch, 'plan')} />}
      {step === 'plan' && <Plan settings={settings} onBack={back} onSave={(patch) => save(patch, 'ai')} />}
      {step === 'ai' && <Connect settings={settings} installed={installed} keys={keys} onBack={back} onSave={(patch) => save(patch, 'photos')} />}
      {step === 'photos' && <Photos state={keys.PIXABAY_API_KEY} onBack={back} onNext={() => go('words')} />}
      {step === 'words' && <Words settings={settings} onBack={back} onSkip={() => go('done')} />}
    </main>
  );
}

/** What Kibo says, and its language when it isn't English. */
type Line = { text: string; lang?: string };

const pictureOf = (name: string) => `/welcome/${name}.webp`;

/** One question: Kibo on one side, who answers every choice, and what to choose on the other. */
function Ask({ step, picture = step, says: { text, lang }, title, id, note, children }: { step: Exclude<Open, 'intro'>; picture?: string; says: Line; title: string; id?: string; note?: ReactNode; children: ReactNode }) {
  const at = STEPS.findIndex(([s]) => s === step);
  return (
    <>
      <aside className="kibo">
        <span className="brand"><Logotype /></span>
        <div className="bubble" role="status"><p key={text} lang={lang} dir="auto">{text}</p></div>
        <img key={`${step} ${text}`} src={pictureOf(picture)} alt="" width={480} height={480} />
      </aside>
      <section className="kibo-ask">
        <ol className="steps" aria-label={`Setup, step ${at + 1} of ${STEPS.length}`}>{STEPS.map(([s, name], i) => <li key={s} className={i === at ? 'on' : i < at ? 'ok' : ''} aria-current={i === at ? 'step' : undefined}>{name}</li>)}</ol>
        <h1 id={id}>{title}</h1>
        {note && <p className="muted">{note}</p>}
        {children}
      </section>
    </>
  );
}

type Step<P> = { settings: Settings; onSave: (patch: P) => Promise<void> };

/** Saves with the button or Enter, once, and says so when it didn't work. */
function useSave<P>(patch: P, onSave: (patch: P) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = () => {
    if (busy) return;
    setBusy(true);
    setError('');
    onSave(patch).catch((e: unknown) => { setError(messageOf(e)); setBusy(false); });
  };
  useKeys({ Enter: save });
  return { save, busy, error };
}

function Foot({ onBack, save, busy, error, note, label = 'Continue' }: { onBack?: () => void; note?: ReactNode; label?: string } & ReturnType<typeof useSave>) {
  return (
    <>
      {error && <p className="sm err mt-4" role="alert">{error}</p>}
      <div className="foot">
        {onBack ? <Button type="button" variant="ghost" onClick={onBack}>Back</Button> : <span className="sm muted">{note}</span>}
        <Button type="button" size="lg" aria-busy={busy || undefined} onClick={save}>{busy && <span className="spin" />}{label}<Key>Enter</Key></Button>
      </div>
    </>
  );
}

const COMES_BACK = ['1 day', '4 days', '2 weeks', '2 months'];

/** What KiboWeb is, shown with a real card. */
function Intro({ settings: { learning, native }, onSave }: Step<void>) {
  const { account } = useShell();
  const saving = useSave(undefined, onSave);
  const [moment, task] = NATIVE_INFO[native].situation;
  const [before, word, after] = LEARNING_INFO[learning].answer.split('*');
  return (
    <>
      <span className="brand"><Logotype /></span>
      <div className="hello"><div><img src="/welcome/intro.webp" alt="" width={1534} height={764} /><p>Hi, I’m Kibo!</p></div></div>
      <h1>Learn new words by using them</h1>
      <ol className="tour">
        <li>
          <h2>I give you a situation</h2>
          <p className="say own" {...own(native)}>{moment} <b>{task}</b></p>
        </li>
        <li>
          <h2>You say it your way</h2>
          <div className="reply"><p lang={learning}>{before}<span className="mark in">{word}</span>{after}</p><p className="verdict"><Icon name="check" />Correct</p></div>
        </li>
        <li>
          <h2>It comes back in time</h2>
          <div className="reply"><p>Just before you forget it.</p><ul className="back">{COMES_BACK.map((when) => <li key={when}>{when}</li>)}</ul></div>
        </li>
      </ol>
      <Foot {...saving} label="Let’s start" note={account ? 'Your words are saved with your account.' : 'Your words are saved on this computer.'} />
    </>
  );
}

function Languages({ settings, onBack, onSave }: Step<Pick<Settings, 'learning' | 'native' | 'home'>> & { onBack: () => void }) {
  const [learning, setLearning] = useState(settings.learning);
  const [{ native, home }, setExplains] = useState<Explains>(settings);
  const [says, say] = useState<Line>({ text: 'First things first. What are we learning?' });
  const saving = useSave({ learning, native, home }, onSave);
  const explain = (next: Explains) => {
    setExplains(next);
    if (next.native !== native) say({ text: NATIVE_INFO[next.native].agreed, lang: NATIVE_INFO[next.native].tag });
  };
  const learn = (next: Learning) => {
    setLearning(next);
    say({ text: LEARNING_INFO[next].hello, lang: next });
    setExplains({ native: native === learning ? next : anotherThan(next, native), home: anotherThan(next, home) });
  };
  // Kibo travels to where the language is spoken. All are fetched at once, so that none comes late.
  for (const l of LEARNING) preload(pictureOf(`languages-${l}`), { as: 'image' });
  const [moment, task] = NATIVE_INFO[native].situation;
  const [before, word, after] = LEARNING_INFO[learning].answer.split('*');
  return (
    <Ask step="languages" picture={`languages-${learning}`} says={says} id="q" title="Choose your language" note="You can change it later, or learn more than one.">
      <RadioGroup aria-labelledby="q" className="mt-5 grid-cols-2 sm:grid-cols-3" value={learning} onValueChange={(l) => learn(l as Learning)}>
        {LEARNING.map((l) => <RadioCard key={l} value={l} autoFocus={l === settings.learning}><Flag of={LEARNING_INFO[l].flag} /><span><b lang={l}>{LEARNING_INFO[l].own}</b>{l !== 'en' && <small>{LEARNING_INFO[l].name}</small>}</span></RadioCard>)}
      </RadioGroup>
      <div className="mt-8"><ExplainsPicker big id="native" value={{ native, home }} learning={learning} onChange={explain} /></div>
      <figure className="sample">
        <figcaption>A card will look like this</figcaption>
        <p className="say own" {...own(native)}>{moment} <b>{task}</b></p>
        <p className="reply" lang={learning}>{before}<span className="mark in">{word}</span>{after}</p>
      </figure>
      <Foot {...saving} onBack={onBack} />
    </Ask>
  );
}

/** What Kibo answers to each level. */
const TO_LEVEL: Record<Taught, string> = {
  A1: 'Good place to start. We’ll keep it short and simple.',
  A2: 'You can already tell a small story. Let’s make it longer.',
  B1: 'You get by already. Next, we make you sound natural.',
  B2: 'Nice. Now we go after the words you keep avoiding.',
  C1: 'Show-off! I’ll save the hard ones for you.',
};
const TAUGHT = ['A1', 'A2', 'B1', 'B2', 'C1'] as const satisfies readonly Taught[];

function Level({ settings, onBack, onSave }: Step<Pick<Settings, 'level' | 'goal' | 'goalHours'>> & { onBack: () => void }) {
  const [level, setLevel] = useState<Cefr>(settings.level);
  const [says, say] = useState(`Read these to me. How far can you go in ${LEARNING_INFO[settings.learning].name}?`);
  // The next step starts from a goal that fits this level.
  const same = level === settings.level;
  const saving = useSave({ level, goal: same ? settings.goal : levelsAbove(level)[0] ?? 'C2', goalHours: same ? settings.goalHours : HOURS_A_LEVEL }, onSave);
  const { levels } = LEARNING_INFO[settings.learning];
  return (
    <Ask step="level" says={{ text: says }} id="q" title="Which is the last one you understand?" note="Without help. If you’re just starting, choose the first.">
      <RadioGroup aria-labelledby="q" className="mt-6" value={level} onValueChange={(l) => { setLevel(l as Taught); say(TO_LEVEL[l as Taught]); }}>
        {TAUGHT.map((l) => <RadioCard key={l} value={l} autoFocus={l === settings.level} className="level"><span className="code">{l}</span><span><q lang={settings.learning}>{levels[l]}</q><small>{LEVEL_NAMES[l]}</small></span></RadioCard>)}
      </RadioGroup>
      <Foot {...saving} onBack={onBack} />
    </Ask>
  );
}

/** How long the goal takes with the same time every day: "5 weeks", "7 months", "2.5 years". */
function pace(goalHours: number, minutes: number): string {
  const days = (goalHours * 60) / minutes;
  if (days < 14) return count(Math.ceil(days), 'day');
  if (days < 60) return count(Math.round(days / 7), 'week');
  if (days < 700) return count(Math.round(days / 30.4), 'month');
  const years = Math.round(days / 182.5) / 2;
  return `${years} years`;
}

function Plan({ settings, onBack, onSave }: Step<Pick<Settings, 'goal' | 'goalHours' | 'dailyMinutes'>> & { onBack: () => void }) {
  const { level } = settings;
  const [goal, setGoal] = useState(settings.goal);
  const [goalHours, setHours] = useState(settings.goalHours);
  const [dailyMinutes, setDaily] = useState(settings.dailyMinutes);
  const saving = useSave({ goal, goalHours, dailyMinutes }, onSave);
  const above = levelsAbove(level);
  // Kibo counts again after every change.
  const [touched, touch] = useState(false);
  const says = touched ? `${duration(dailyMinutes)} a day takes you to ${goal} in about ${pace(goalHours, dailyMinutes)}.` : `You’re at ${level} now. How far do we go?`;
  const change = <T,>(set: (value: T) => void) => (value: T) => { touch(true); set(value); };
  const choose = (next: Cefr) => { setGoal(next); setHours((above.indexOf(next) + 1) * HOURS_A_LEVEL); };
  return (
    <Ask step="plan" says={{ text: says }} title="Where do you want to get?">
      <h2 className="mt-7 mb-3">My goal</h2>
      <Segmented label="Goal" value={goal} options={above.map((l) => ({ value: l, label: l }))} onChange={change(choose)} />
      <p className="sm muted mt-2">{LEVEL_NAMES[goal]}</p>
      <h2 className="mt-7 mb-3"><label htmlFor="hours">Study time to get there</label></h2>
      <div className="max-w-[220px]"><Hours id="hours" value={goalHours} onChange={change(setHours)} /></div>
      <p className="sm muted mt-2">About {HOURS_A_LEVEL} hours a level for most people. Films, reading and lessons count too, not only cards.</p>
      <h2 className="mt-7 mb-3">Every day</h2>
      <Daily live value={dailyMinutes} onChange={change(setDaily)} />
      <p className="sm muted mt-2">Busy days are fine: {DAY_NEEDS.reviews} reviews or {Math.min(DAY_NEEDS.minutes, dailyMinutes)} minutes keep your streak.</p>
      <Foot {...saving} onBack={onBack} />
    </Ask>
  );
}

function Connect({ settings, installed, keys, onBack, onSave }: Step<Pick<Settings, 'jobs'>> & { installed: Installed; keys: Keys; onBack: () => void }) {
  const router = useRouter();
  const { account } = useShell();
  const [chosen, setProvider] = useState<ProviderId | null>(null);
  const [typed, setTyped] = useState('');
  const [testing, setTesting] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  const savedKey = (p: ProviderId) => { const { key } = PROVIDER_INFO[p]; return key ? keys[key] : null; };
  const usable = (p: ProviderId) => (PROVIDER_INFO[p].kind === 'program' ? installed[p] : Boolean(savedKey(p)?.from));
  const now = settings.jobs.write.provider;
  const provider = chosen ?? [now, ...PROGRAMS, ...SERVICES].find(usable) ?? 'gemini';
  const info = PROVIDER_INFO[provider];
  const state = savedKey(provider);
  const ready = usable(provider) || Boolean(typed.trim());
  const keyField = useRef<HTMLInputElement>(null);
  const choose = (next: string) => { setProvider(next as ProviderId); setTyped(''); setProblem(null); };

  const test = async () => {
    if (!ready || testing) return;
    setTesting(true);
    setProblem(null);
    try {
      if (info.kind === 'key' && typed.trim()) await api('POST', 'settings/key', { name: info.key, key: typed.trim() });
      const { defaults } = await api<Models>('GET', `settings/models?provider=${provider}`);
      const result = await api<TestResult>('POST', 'settings/test', { provider, model: defaults.photo });
      // Going through the setup again keeps the models chosen in Settings.
      if (result.ok) return await onSave({ jobs: provider === now ? settings.jobs : { write: { provider, model: defaults.write }, check: { provider, model: defaults.check }, photo: { provider, model: defaults.photo } } });
      setProblem(result);
    } catch (e) {
      setProblem({ title: 'The test didn’t pass.', fix: messageOf(e) });
    }
    setTesting(false);
  };
  useKeys({ Enter: test });

  const says = testing ? `One moment. I’m asking ${info.short} for an example.`
    : problem ? 'Hmm, that didn’t work. Here is what to do.'
    : !chosen ? 'I need a brain to write and check your cards. Whose?'
    : info.kind === 'program' ? `${info.short} it is. I’ll use the account you already have.`
    : usable(provider) ? `${info.short} it is. Your key is already here.`
    : info.free ? `${info.short} is free! Get a key, and paste it for me.`
    : `${info.short} works with a key. Paste it, and I’ll try it.`;
  const card = (p: ProviderId, note?: string) => (
    <RadioCard key={p} value={p} disabled={!installed[p] || testing} autoFocus={p === provider}><Logo provider={p} /><span><b>{PROVIDER_INFO[p].short}</b><small><span className={PROVIDER_INFO[p].free && 'free'}>{PROVIDER_INFO[p].tag}</span>{note && `, ${note}`}</small></span></RadioCard>
  );
  return (
    <Ask step="ai" says={{ text: says }} id="q" title="Choose your AI" note="One is enough to start. In Settings each job can have its own.">
      {provider !== 'gemini' && (
        <div className="offer">
          <Logo provider="gemini" />
          <p><b>No paid plan? Use Gemini.</b><span className="sm muted">It’s free with a Google account.</span></p>
          <Button type="button" variant="secondary" disabled={testing} onClick={() => { flushSync(() => choose('gemini')); keyField.current?.focus(); }}>Use Gemini</Button>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void test(); }}>
        <RadioGroup aria-labelledby="q" className="mt-6 block" value={provider} onValueChange={choose}>
          {!account && <><div className="mb-2 flex items-center justify-between gap-3"><h2>On this computer, with your own account</h2>{PROGRAMS.some((p) => !installed[p]) && <Button type="button" variant="ghost" className="-mr-3.5 shrink-0" onClick={() => router.refresh()}><Icon name="retry" />Look again</Button>}</div>
          <div className="choices grid-cols-2">{PROGRAMS.map((p) => card(p, installed[p] ? undefined : 'not installed'))}</div></>}
          <h2 className={account ? 'mb-3' : 'mt-6 mb-3'}>With a key</h2>
          <div className="choices">{SERVICES.map((p) => card(p, savedKey(p)?.from ? 'key saved' : undefined))}</div>
        </RadioGroup>
        <p className="sm muted mt-4">{info.about}</p>
        {info.kind === 'key' && (
          <div className="mt-5">
            {provider === 'gemini' && !state?.from && <div className="mb-5"><h2>Get your free key</h2><GeminiSteps /></div>}
            <Label htmlFor="key">{info.short} API key</Label>
            <Input ref={keyField} key={provider} id="key" type="password" autoComplete="off" readOnly={state?.from === 'env'} placeholder={state?.from ? `${state.from === 'env' ? 'Set in .env' : 'Saved'}, ends in ${state.last4}` : 'Paste the key'} value={typed} onChange={(e) => { setTyped(e.target.value); setProblem(null); }} />
            <p className="sm muted mt-2">{account ? 'Kept with your account.' : 'Kept on this computer only.'}{provider !== 'gemini' && <> <a href={info.site} target="_blank" rel="noreferrer">Get a key</a></>}</p>
          </div>
        )}
        {problem && <div className="mt-5"><Trouble {...problem} /></div>}
        <div className="foot">
          {testing ? <span /> : <Button type="button" variant="ghost" onClick={onBack}>Back</Button>}
          <Button key={problem ? 'again' : 'test'} size="lg" autoFocus={Boolean(problem)} disabled={!ready} aria-busy={testing || undefined}>
            {testing ? <><span className="spin" />Testing</> : <>{problem ? <><Icon name="retry" />Test again</> : 'Test and continue'}<Key>Enter</Key></>}
          </Button>
        </div>
      </form>
    </Ask>
  );
}

/** The key is optional: without it, photos come from the free collections alone. */
function Photos({ state, onBack, onNext }: { state: KeyState; onBack: () => void; onNext: () => Promise<void> }) {
  const { account } = useShell();
  const [typed, setTyped] = useState('');
  const key = typed.trim();
  const ready = Boolean(key || state.from);
  const { save, busy, error } = useSave(key, async () => {
    if (!ready) return onNext();
    if (key) await api('POST', 'settings/key', { name: 'PIXABAY_API_KEY', key });
    await onNext();
  });
  return (
    <Ask step="photos" says={{ text: key ? 'Thanks! Better photos are coming.' : state.from ? 'Your key is already here. Shall we go on?' : 'A photo helps a word stick. This one is up to you.' }} title="Better photos, for free" note="With a Pixabay key there are more photos to choose from. Without it, I look in open collections, and draw a picture when nothing fits.">
      <form onSubmit={(e) => { e.preventDefault(); if (ready) save(); }}>
        {!state.from && (
          <ol className="how">
            <li>Open <a href="https://pixabay.com/api/docs/" target="_blank" rel="noreferrer">Pixabay’s key page</a> and log in. The account is free.</li>
            <li>Under Search Images, copy the key shown beside “key”.</li>
            <li>Paste it here.</li>
          </ol>
        )}
        <div className="mt-6">
          <Label htmlFor="photo-key">Pixabay key</Label>
          <Input id="photo-key" type="password" autoComplete="off" readOnly={state.from === 'env'} aria-invalid={Boolean(error) || undefined} placeholder={state.from ? `${state.from === 'env' ? 'Set in .env' : 'Saved'}, ends in ${state.last4}` : 'Paste the key'} value={typed} onChange={(e) => setTyped(e.target.value)} />
          <p className={error ? 'sm err mt-2' : 'sm muted mt-2'} role={error ? 'alert' : undefined}>{error || (account ? 'Kept with your account.' : 'Kept on this computer only.')}</p>
        </div>
        <div className="foot">
          <Button type="button" variant="ghost" onClick={onBack}>Back</Button>
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            {!ready && <Button type="button" variant="secondary" size="lg" disabled={busy} onClick={save}>Skip for now</Button>}
            <Button size="lg" disabled={!ready} aria-busy={busy || undefined}>{busy && <span className="spin" />}Continue<Key>Enter</Key></Button>
          </div>
        </div>
      </form>
    </Ask>
  );
}

function Words({ settings: { learning }, onBack, onSkip }: { settings: Settings; onBack: () => void; onSkip: () => void }) {
  const [words, setWords] = useState(0);
  const says = !words ? 'Last one! Which words did you meet this week?'
    : words > MAX_WORDS ? `That’s a lot! ${MAX_WORDS} at a time, please.`
    : words === 1 ? 'One word is a start. Any more?'
    : `${words} words! I can’t wait to use them.`;
  return (
    <Ask step="words" says={{ text: says }} title={`Your first ${LEARNING_INFO[learning].name} words`} note="Paste a few, one per line.">
      <AddWords first saved={[]} onCount={setWords} skip={<div className="flex gap-1"><Button type="button" variant="ghost" onClick={onBack}>Back</Button><Button type="button" variant="ghost" onClick={onSkip}>Skip for now</Button></div>} />
    </Ask>
  );
}
