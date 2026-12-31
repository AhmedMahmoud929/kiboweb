'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { TestResult } from '@/lib/app';
import { api, messageOf } from '@/lib/client/api';
import { fanfare } from '@/lib/client/fanfare';
import { count, duration } from '@/lib/client/format';
import { speak } from '@/lib/client/voice';
import { JOBS, PROVIDERS, type Job, type JobSetting, type Profile, type ProviderId, type Settings, type StoryTaste } from '@/lib/contract';
import { minutesFor } from '@/lib/core/limits';
import { DAY_NEEDS } from '@/lib/core/streak';
import type { Goals } from '@/lib/game-store';
import { LEARNING_INFO } from '@/lib/languages';
import { defaultsFor, KEYS, PROVIDER_INFO, warningOf, type KeyName, type KeyState } from '@/lib/providers';
import { ChooseGoals } from '../goals/choose';
import { LanguageList } from '../languages/list';
import { Icon } from '../icon';
import { useShell } from '../shell';
import { Account } from './account';
import { Segmented, Trouble } from '../common';
import { YourData } from './your-data';
import { TasteFields } from '../stories/taste';
import { CardsADay, Daily, GoalFields, useModels, type Models } from './fields';
import { GeminiSteps, Logo, ModelPicker, ProviderPicker, type Installed } from './pickers';

const JOB_NAMES: Record<Job, string> = { write: 'Write cards', check: 'Check answers', photo: 'Choose photo' };
/** What each job is asked for. */
const JOB_WORK: Record<Job, string> = {
  write: 'New cards, structures, stories and the questions of episodes.',
  check: 'Your sentences, and the words and sentences you tap.',
  photo: 'Picks the photo that fits a card.',
};
const ownerOf = (key: KeyName) => PROVIDERS.find((p) => PROVIDER_INFO[p].key === key);
const PHOTO_KEYS = {
  PIXABAY_API_KEY: { name: 'Pixabay key', note: 'Used to find photos. The key is free.', site: 'https://pixabay.com/api/docs/' },
  PEXELS_API_KEY: { name: 'Pexels key', note: 'A second place to find photos. The key is free.', site: 'https://www.pexels.com/api/' },
};
const keyNames = (key: KeyName) => {
  const owner = ownerOf(key);
  return owner ? { name: `${PROVIDER_INFO[owner].short} API key`, note: `Used when you choose ${PROVIDER_INFO[owner].name} above.${owner === 'gemini' ? ' The key is free.' : ''}`, site: PROVIDER_INFO[owner].site } : PHOTO_KEYS[key as keyof typeof PHOTO_KEYS];
};

export function SettingsPage({ profiles, initial, keys: initialKeys, installed, stories }: { profiles: Profile[]; stories: StoryTaste | null; initial: Settings; keys: Record<KeyName, KeyState>; installed: Installed }) {
  const router = useRouter();
  const { account, toast, theme, setTheme } = useShell();
  const [settings, setSettings] = useState(initial);
  // The languages can be changed from the header too.
  useEffect(() => setSettings(initial), [initial]);
  const [keys, setKeys] = useState(initialKeys);
  const [adding, setAdding] = useState<KeyName[]>([]);

  const put = async (patch: Partial<Settings>, said: string) => {
    const before = settings;
    setSettings({ ...settings, ...patch });
    try {
      setSettings((await api<{ settings: Settings }>('PATCH', 'settings', patch)).settings);
      // The voice and the languages are read by every page.
      router.refresh();
      toast(said, { label: 'Undo', run: () => void api<{ settings: Settings }>('PATCH', 'settings', before).then((r) => { setSettings(r.settings); router.refresh(); }) });
    } catch (e) {
      setSettings(before);
      toast(messageOf(e));
    }
  };
  const [goals, setGoals] = useState<Goals | null>(null);
  const { learning, level, goal, goalHours, dailyMinutes, newPerDay, reviewsPerDay, voice, sounds, jobs } = settings;
  const language = LEARNING_INFO[learning];
  const used = [...new Set(JOBS.map((job) => jobs[job].provider))];
  const useGemini = () => {
    const free = defaultsFor('gemini', null);
    put({ jobs: Object.fromEntries(JOBS.map((job) => [job, { provider: 'gemini', model: free[job] }])) as Settings['jobs'] }, keys.GEMINI_API_KEY.from ? 'Gemini does every job now' : 'Gemini does every job now. Add its key below');
    if (!keys.GEMINI_API_KEY.from) setAdding([...adding, 'GEMINI_API_KEY']);
  };
  const inUse = (key: KeyName) => key in PHOTO_KEYS || Boolean(keys[key].from) || adding.includes(key) || JOBS.some((job) => PROVIDER_INFO[jobs[job].provider].key === key);
  const startAgain = () => api('POST', 'setup', { step: 'intro' }).then(() => router.push('/welcome'), (e: unknown) => toast(messageOf(e)));
  return (
    <main className="wrap">
      <div className="set">
        <h1 className="mb-8">Settings</h1>
        {account && <Account name={account} />}
        <section className="sec" id="languages">
          <div><h2><Icon name="translate" />Languages</h2><p className="sm muted">Each language you learn has its own words, level and hours. The streak and the daily goals are shared.</p></div>
          <LanguageList profiles={profiles} />
        </section>
        <section className="sec">
          <div><h2><Icon name="spark" />AI</h2><p className="sm muted">Choose who does each job. Test sends a small example and shows the reply.</p><p className="sm"><Link href="/usage">See AI usage</Link></p>
            {used.every((p) => !PROVIDER_INFO[p].free) && <p className="sm muted mt-3">No paid plan? <button type="button" className="link" onClick={useGemini}>Use Gemini for everything</button>. It’s free.</p>}</div>
          <div>{JOBS.map((job) => <JobRow key={job} job={job} value={jobs[job]} keys={keys} installed={installed} onChange={(value, name) => put({ jobs: { ...jobs, [job]: value } }, `${JOB_NAMES[job]}: ${PROVIDER_INFO[value.provider].name}, ${name}`)} />)}
            <ul className="abouts">{used.map((p) => <li key={p}><Logo provider={p} /><span><b>{PROVIDER_INFO[p].name}</b> {PROVIDER_INFO[p].about}</span></li>)}</ul></div>
        </section>
        <section className="sec" id="keys">
          <div><h2><Icon name="key" />Keys</h2><p className="sm muted">{account ? 'Kept with your account. Nobody else’s cards use them.' : 'Kept on this computer only. Nobody else sees them.'}</p></div>
          <div>
            {KEYS.filter(inUse).map((name) => <KeyRow key={name} name={name} state={keys[name]} autoFocus={adding.at(-1) === name} onSaved={(state) => { setKeys({ ...keys, [name]: state }); toast(`${keyNames(name).name} ${state.from ? 'saved' : 'removed'}`); }} />)}
            {KEYS.some((k) => !inUse(k)) && (
              <div className="more-keys"><p className="sm muted">Add a key for</p>
                {KEYS.filter((k) => !inUse(k)).map((key) => { const owner = ownerOf(key); return owner && <Button key={key} type="button" variant="secondary" onClick={() => setAdding([...adding, key])}><Logo provider={owner} />{PROVIDER_INFO[owner].short}</Button>; })}
              </div>
            )}
          </div>
        </section>
        <section className="sec" id="goal">
          <div><h2><Icon name="target" />Goal</h2><p className="sm muted">For {language.name}. About 200 hours take most people from one level to the next.</p></div>
          <div className="gl"><GoalFields value={{ level, goal, goalHours }} onChange={(g) => put(g, `Goal is now ${g.level} → ${g.goal}, ${g.goalHours} hours`)} /></div>
        </section>
        <section className="sec" id="daily">
          <div><h2><Icon name="calendar" />Study a day</h2><p className="sm muted">Your plan for a day. For the streak, {DAY_NEEDS.reviews} reviews or {Math.min(DAY_NEEDS.minutes, dailyMinutes)} minutes are enough.</p></div>
          <div><Daily value={dailyMinutes} onChange={(m) => m !== dailyMinutes && put({ dailyMinutes: m }, `Your plan is now ${duration(m)} a day`)} />
            <Button type="button" variant="secondary" className="mt-4" onClick={() => api<Goals>('GET', 'goals').then(setGoals, (e: unknown) => toast(messageOf(e)))}><Icon name="check" />Choose daily goals</Button>
            {goals && <ChooseGoals goals={goals} onClose={() => setGoals(null)} onSaved={({ plan }) => setSettings((s) => ({ ...s, dailyMinutes: plan }))} />}
          </div>
        </section>
        <section className="sec" id="cards">
          <div><h2><Icon name="cards" />Cards a day</h2><p className="sm muted">The most {language.name} cards one day brings. The rest wait for the next day.</p></div>
          <div>
            <div className="gl two">
              <div><Label htmlFor="new-cards">New words</Label><CardsADay id="new-cards" value={newPerDay} onChange={(n) => put({ newPerDay: n }, n ? `Up to ${count(n, 'new word')} a day now` : 'No new words for now')} /></div>
              <div><Label htmlFor="review-cards">Reviews</Label><CardsADay id="review-cards" value={reviewsPerDay} onChange={(n) => put({ reviewsPerDay: n }, `Up to ${count(n, 'review')} a day now`)} /></div>
            </div>
            <p className="sm muted mt-2">{reviewsPerDay < newPerDay ? `A new word counts as a review too, so no more than ${reviewsPerDay} can come.` : `A new word counts as a review too, and reviews go first. ${count(reviewsPerDay, 'review')} take about ${duration(minutesFor(reviewsPerDay))}.`}</p>
          </div>
        </section>
        {stories && <Stories initial={stories} />}
        <section className="sec">
          <div><h2><Icon name="sound" />Voice speed</h2><p className="sm muted">How fast {language.name} is read to you.</p></div>
          <div className="flex flex-wrap items-center">
            <Segmented label="Voice speed" value={voice} options={[{ value: 'slow', label: 'Slow' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Fast' }]} onChange={(v) => v !== voice && put({ voice: v }, `Voice speed is now ${v}`)} />
            <Button type="button" variant="secondary" onClick={() => speak(language.voiceTest, voice, learning)}><Icon name="sound" />Hear it</Button>
          </div>
        </section>
        <section className="sec">
          <div><h2><Icon name="bell" />Sounds</h2><p className="sm muted">A short chime for a right answer after a story or an episode, and when you win a badge.</p></div>
          <div className="flex flex-wrap items-center">
            <Segmented label="Sounds" value={sounds ? 'on' : 'off'} options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} onChange={(v) => (v === 'on') !== sounds && put({ sounds: v === 'on' }, `Sounds are ${v}`)} />
            <Button type="button" variant="secondary" onClick={() => void fanfare()}><Icon name="sound" />Hear it</Button>
          </div>
        </section>
        <section className="sec">
          <div><h2><Icon name="culture" />Appearance</h2><p className="sm muted">System follows your computer, also when it changes in the evening.</p></div>
          <div><Segmented label="Appearance" value={theme} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} onChange={setTheme} /></div>
        </section>
        <YourData />
        <section className="sec">
          <div><h2><Icon name="flag" />First steps</h2><p className="sm muted">Go through the setup again. Your words are kept.</p></div>
          <div><Button type="button" variant="secondary" onClick={startAgain}><Icon name="retry" />Start setup again</Button></div>
        </section>
      </div>
    </main>
  );
}

/** Shown once stories were unlocked and set up. */
function Stories({ initial }: { initial: StoryTaste }) {
  const { toast } = useShell();
  const [taste, setTaste] = useState(initial);
  const change = (next: StoryTaste) => {
    const before = taste;
    setTaste(next);
    api('POST', 'stories', { do: 'taste', taste: next }).then(() => {}, (e: unknown) => { setTaste(before); toast(messageOf(e)); });
  };
  return (
    <section className="sec" id="stories">
      <div><h2><Icon name="reading" />Stories</h2><p className="sm muted">Changes count from the next story.</p></div>
      <TasteFields value={taste} onChange={change} />
    </section>
  );
}

function JobRow({ job, value, keys, installed, onChange }: { job: Job; value: JobSetting; keys: Record<KeyName, KeyState>; installed: Installed; onChange: (value: JobSetting, modelName: string) => void }) {
  const { learning } = useShell();
  const [result, setResult] = useState<TestResult | 'testing' | null>(null);
  const { models } = useModels(value.provider, keys);
  const warning = warningOf(value.provider, value.model);
  const change = (next: JobSetting, name: string) => { setResult(null); onChange(next, name); };
  const changeProvider = async (provider: ProviderId) => {
    const { models: list, defaults }: Models = provider === 'claude-code' ? PROVIDER_INFO[provider] : await api<Models>('GET', `settings/models?provider=${provider}`).catch(() => PROVIDER_INFO[provider]);
    const model = defaults[job];
    change({ provider, model }, list.find((m) => m.id === model)?.name ?? model);
  };
  const test = async () => {
    if (result === 'testing') return;
    setResult('testing');
    setResult(await api<TestResult>('POST', 'settings/test', value).catch((e: unknown): TestResult => ({ ok: false, seconds: 0, title: 'The test didn’t run.', fix: messageOf(e) })));
  };
  return (
    <>
      <div className="job">
        <h3>{JOB_NAMES[job]}<small>{JOB_WORK[job]}</small></h3>
        <div><Label htmlFor={`p-${job}`}>Provider</Label><ProviderPicker id={`p-${job}`} value={value.provider} installed={installed} onChange={changeProvider} /></div>
        <div><Label htmlFor={`m-${job}`}>Model</Label><ModelPicker id={`m-${job}`} value={value.model} models={models} onChange={(model, name) => change({ ...value, model }, name)} /></div>
        <Button type="button" variant="secondary" aria-busy={result === 'testing' || undefined} aria-label={result === 'testing' ? undefined : `Test ${JOB_NAMES[job].toLowerCase()}`} onClick={test}>{result === 'testing' ? <><span className="spin" />Testing</> : 'Test'}</Button>
      </div>
      {warning && <p className="sm muted mt-2">{warning}</p>}
      {result && result !== 'testing' && (result.ok ? (
        <div className="job-r" role="status"><p><Icon name="check" /><span>{PROVIDER_INFO[value.provider].short} answered in <strong className="num font-medium">{result.seconds} s</strong></span></p><q lang={learning}>“{result.reply}”</q></div>
      ) : (
        <div className="mt-3"><Trouble title={result.title} fix={result.seconds >= 1 ? `${result.fix} It answered after ${result.seconds} s.` : result.fix} /></div>
      ))}
    </>
  );
}

function KeyRow({ name, state, autoFocus = false, onSaved }: { name: KeyName; state: KeyState; autoFocus?: boolean; onSaved: (state: KeyState) => void }) {
  const [typed, setTyped] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { name: label, note, site } = keyNames(name);
  const save = async (key: string) => {
    setBusy(true);
    try {
      const { state: saved } = await api<{ state: KeyState }>('POST', 'settings/key', { name, key });
      setTyped('');
      setReplacing(false);
      onSaved(saved);
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  };
  const shown = state.from && !replacing;
  return (
    <form className="kf" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) void save(typed.trim()); }}>
      <Label htmlFor={name}>{label}</Label>
      {shown ? (
        <>
          <Input id={name} readOnly value={state.from === 'env' ? `Set in .env, ends in ${state.last4}` : `Saved, ends in ${state.last4}`} />
          {state.from === 'env' ? <Button type="button" variant="secondary" disabled>Read only</Button> : <Button type="button" variant="secondary" onClick={() => setReplacing(true)}>Replace</Button>}
        </>
      ) : (
        <>
          <Input id={name} type="password" autoComplete="off" autoFocus={replacing || autoFocus} placeholder="Paste the key" value={typed} aria-invalid={Boolean(error) || undefined} aria-describedby={`${name}-note`} onChange={(e) => { setTyped(e.target.value); setError(''); }} />
          <Button variant="secondary" disabled={!typed.trim()} aria-busy={busy || undefined}>{busy && <span className="spin" />}Save</Button>
        </>
      )}
      <p className={error ? 'sm err' : 'sm muted'} role={error ? 'alert' : undefined} id={`${name}-note`}>
        {error || (state.from === 'env' ? 'Change it in the .env file, then restart KiboWeb.' : note)}
        {!state.from && !error && name !== 'GEMINI_API_KEY' && <> <a href={site} target="_blank" rel="noreferrer">Get one</a></>}
        {replacing && !error && <> <button type="button" className="link" onClick={() => { setReplacing(false); setTyped(''); }}>Keep the old one</button> or <button type="button" className="link" onClick={() => save('')}>remove it</button>.</>}
      </p>
      {name === 'GEMINI_API_KEY' && !state.from && <div className="sm"><GeminiSteps /></div>}
    </form>
  );
}
