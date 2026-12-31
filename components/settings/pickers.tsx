'use client';
import { useState } from 'react';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PROVIDERS, type ProviderId } from '@/lib/contract';
import { explainsItself, LEARNING_INFO, NATIVE, NATIVE_INFO, type Learning, type Native } from '@/lib/languages';
import { PROVIDER_INFO, type Model } from '@/lib/providers';
import { Icon } from '../icon';
import { useShell } from '../shell';

export type Installed = Record<ProviderId, boolean>;
export const PROGRAMS = PROVIDERS.filter((p) => PROVIDER_INFO[p].kind === 'program');
export const SERVICES = PROVIDERS.filter((p) => PROVIDER_INFO[p].kind === 'key');

const BLACK: ReadonlySet<string> = new Set(['anthropic', 'grok', 'openai', 'xai']);
export const Logo = ({ provider }: { provider: ProviderId }) => <img className={BLACK.has(provider) ? 'logo ink' : 'logo'} src={`/logos/${provider}.svg`} alt="" />;

/** Only beside the name of its language, never instead of it. */
export const Flag = ({ of }: { of: string }) => <img className="flag" src={`/flags/${of}.svg`} alt="" />;

/** How to get the free key. */
export const GeminiSteps = () => (
  <ol className="how">
    <li>Open <a href={PROVIDER_INFO.gemini.site} target="_blank" rel="noreferrer">Google AI Studio</a> and sign in with your Google account.</li>
    <li>Accept the terms. Google makes a key for you. If there is none, click Create API key.</li>
    <li>Copy the key and paste it here. You don’t need to add a payment card.</li>
  </ol>
);

export function ProviderPicker({ id, value, installed, onChange }: { id: string; value: ProviderId; installed: Installed; onChange: (provider: ProviderId) => void }) {
  const { account } = useShell();
  const row = (p: ProviderId) => (
    <SelectItem key={p} value={p} disabled={!installed[p]} side={installed[p] ? PROVIDER_INFO[p].tag : 'Not installed'}><span className="logoed"><Logo provider={p} />{PROVIDER_INFO[p].name}</span></SelectItem>
  );
  return (
    <Select value={value} onValueChange={(p) => onChange(p as ProviderId)}>
      <SelectTrigger id={id}><SelectValue /></SelectTrigger>
      <SelectContent>
        {!account && <SelectGroup><SelectLabel>On this computer, with your account</SelectLabel>{PROGRAMS.map(row)}</SelectGroup>}
        <SelectGroup><SelectLabel>With a key</SelectLabel>{SERVICES.map(row)}</SelectGroup>
      </SelectContent>
    </Select>
  );
}

/** A plain list for a few models; OpenRouter alone has hundreds, so a long one can be searched. */
const FEW = 8;

export function ModelPicker({ id, value, models, onChange }: { id: string; value: string; models: Model[]; onChange: (id: string, name: string) => void }) {
  const [open, setOpen] = useState(false);
  // The saved model stays visible while the list is loading, or when it is no longer offered.
  const all = models.some((m) => m.id === value) ? models : [{ id: value, name: value }, ...models];
  const nameOf = (model: string) => all.find((m) => m.id === model)?.name ?? model;
  if (all.length <= FEW)
    return (
      <Select value={value} onValueChange={(m) => onChange(m, nameOf(m))}>
        <SelectTrigger id={id}><SelectValue /></SelectTrigger>
        <SelectContent>{all.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
      </Select>
    );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><button type="button" id={id} className="field picker" role="combobox" aria-expanded={open} aria-haspopup="listbox"><span>{nameOf(value)}</span><span className="text-muted-foreground"><Icon name="down" /></span></button></PopoverTrigger>
      <PopoverContent align="start" aria-label="Choose a model" className="w-[max(20rem,var(--radix-popover-trigger-width))] max-w-[calc(100vw-1.5rem)] p-0">
        <Command defaultValue={value} filter={(_, search, words) => (search.toLowerCase().split(/\s+/).every((s) => words?.join(' ').toLowerCase().includes(s)) ? 1 : 0)}>
          <CommandInput placeholder="Search models" />
          <CommandList>
            <CommandEmpty>No model has that name.</CommandEmpty>
            {all.map((m) => (
              <CommandItem key={m.id} value={m.id} keywords={[m.name, m.id]} onSelect={() => { setOpen(false); if (m.id !== value) onChange(m.id, m.name); }}>
                <span>{m.name}</span>{m.id === value && <span className="end"><Icon name="check" /></span>}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const Named = ({ own, name, flag, tag }: { own: string; name: string; flag: string; tag: string }) => <span className="logoed"><Flag of={flag} /><span><bdi lang={tag}>{own}</bdi>{own !== name && <span className="muted"> {name}</span>}</span></span>;

export function LearningPicker({ id, value, from, onChange }: { id: string; value: Learning; from: readonly Learning[]; onChange: (learning: Learning) => void }) {
  return (
    <Select value={value} onValueChange={(l) => onChange(l as Learning)}>
      <SelectTrigger id={id}><SelectValue /></SelectTrigger>
      <SelectContent>{from.map((l) => <SelectItem key={l} value={l}><Named {...LEARNING_INFO[l]} tag={l} /></SelectItem>)}</SelectContent>
    </Select>
  );
}

/** The learned language can explain itself, and is offered first for that. `other`: only the learner's own languages. */
export function NativePicker({ id, value, learning, other, onChange }: { id: string; value: Native; learning: Learning; other?: boolean; onChange: (native: Native) => void }) {
  return (
    <Select value={value} onValueChange={(n) => onChange(n as Native)}>
      <SelectTrigger id={id}><SelectValue /></SelectTrigger>
      <SelectContent>
        {!other && <SelectGroup><SelectLabel>The language you’re learning</SelectLabel><SelectItem value={learning} side="In simple words"><Named {...NATIVE_INFO[learning]} /></SelectItem></SelectGroup>}
        <SelectGroup>{!other && <SelectLabel>Another language</SelectLabel>}{NATIVE.filter((n) => n !== learning).map((n) => <SelectItem key={n} value={n}><Named {...NATIVE_INFO[n]} /></SelectItem>)}</SelectGroup>
      </SelectContent>
    </Select>
  );
}

export type Explains = { native: Native; home: Native };
/** Which language explains, and the learner's own beside it when that is the learned one. */
export function ExplainsPicker({ id, value: { native, home }, learning, big, onChange }: { id: string; value: Explains; learning: Learning; big?: boolean; onChange: (value: Explains) => void }) {
  const itself = explainsItself({ learning, native });
  const size = big ? 'text-[length:var(--text-lg)]' : undefined;
  return (
    <>
      <div><Label className={size} htmlFor={id}>Explain it in</Label><NativePicker id={id} value={native} learning={learning} onChange={(n) => onChange({ native: n, home: n === learning ? home : n })} />
        {itself && <p className="sm muted mt-2">Meanings, situations and corrections come in simple {LEARNING_INFO[learning].name}, a little easier than your level.</p>}</div>
      {itself && <div className={big ? 'mt-6' : undefined}><Label className={size} htmlFor={`${id}-home`}>My own language</Label><NativePicker other id={`${id}-home`} value={home} learning={learning} onChange={(n) => onChange({ native, home: n })} />
        <p className="sm muted mt-2">One click away when something still isn’t clear.</p></div>}
    </>
  );
}
