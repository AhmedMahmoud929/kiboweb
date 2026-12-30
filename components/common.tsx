'use client';
import { useRouter } from 'next/navigation';
import { isValidElement, useEffect, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { CardData, CardImage } from '@/lib/contract';
import { NATIVE_INFO, tongueOf, type Learning, type Native, type Tongues } from '@/lib/languages';
import type { Problem } from '@/lib/providers';
import { cn } from '@/lib/utils';
import { Icon } from './icon';
import { Told } from './sentence';
import { useShell } from './shell';

const never = () => () => {};
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** The shortcut, written inside its button. */
export function Key({ children }: { children: string }) {
  const mac = useSyncExternalStore(never, isMac, () => false);
  return <span className="key">{mac ? children.replace('Ctrl', '⌘') : children}</span>;
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (change) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', change);
      return () => list.removeEventListener('change', change);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Going back shows the page as it was left; this brings its numbers up to date. */
export function Fresh() {
  const router = useRouter();
  useEffect(() => {
    router.refresh();
    const onShow = () => document.visibilityState === 'visible' && router.refresh();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [router]);
  return null;
}

export function Hear({ text, label = 'Hear the sentence', learning }: { text: string; label?: string; learning?: Learning }) {
  const { say } = useShell();
  return <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={() => say(text, learning)}><Icon name="sound" /></Button>;
}

/** Says which language a text is in and which way it runs. */
export const own = (native: Native) => ({ lang: NATIVE_INFO[native].tag, dir: NATIVE_INFO[native].dir });

/** Text in the language that explains. When that is the learned one, its words can be tapped, unless it is `still`: inside a link. `known` is the same in the learner's own language. */
export function Own({ native, children, className, still, known, as: Tag = 'p' }: { native: Native; children: ReactNode; className?: string; still?: boolean; known?: string | undefined; as?: 'p' | 'span' }) {
  const { learning } = useShell();
  const card = { learning, native };
  const text = typeof children === 'string' ? children : isValidElement<ComponentProps<typeof Mixed>>(children) && children.type === Mixed ? children.props.text : null;
  const tongue = text === null ? native : tongueOf(text, card);
  return <Tag className={cn('own', className, NATIVE_INFO[tongue].dir === 'rtl' && 'leading-(--leading-ar)')} {...own(tongue)}>{text !== null && !still ? <Told text={text} card={card} known={known} /> : children}</Tag>;
}

/** Arabic with words of the learned language in it: without the isolation a full stop lands on the wrong side. */
export function Mixed({ text, card: { learning } }: { text: string; card: Tongues }) {
  if (!/\p{Script=Arabic}/u.test(text)) return text;
  return text.split(/([\p{Script=Latin}][\p{Script=Latin}\d'’ -]*[\p{Script=Latin}\d]|\p{Script=Latin})/u)
    .map((part, i) => (i % 2 ? <bdi key={i} lang={learning} dir="ltr">{part}</bdi> : part));
}

/** The meaning in the learner's own language, on a card that is explained in the learned one but was not always. */
export const homeMeaning = ({ home }: CardData): string | undefined => home ? (home.short === home.meaning ? home.short : `${home.short}: ${home.meaning}`) : undefined;
export const fullMeaning = ({ short, meaning }: CardData) => (short.native === meaning.native ? short.native : `${short.native}: ${meaning.native}`);

/** What the photo shows, unless saying it would give the word away. */
export const altOf = (image: Pick<CardImage, 'alt'>, term: string) => {
  const key = term.toLowerCase().split(' ')[0] ?? '';
  return image.alt && !image.alt.toLowerCase().includes(key.slice(0, Math.max(4, key.length - 2))) ? image.alt : 'Photo of this situation';
};

export const Trouble = ({ title, fix }: Problem) => (
  <Alert>
    <Icon name="alert" />
    <div><AlertTitle>{title}</AlertTitle><AlertDescription>{fix.split('`').map((t, i) => (i % 2 ? <code key={i}>{t}</code> : t))}</AlertDescription></div>
  </Alert>
);

export const Bar = ({ label, value, max, className }: { label: string; value: number; max: number; className?: string }) => <Progress aria-label={label} value={Math.min(max, value)} max={max} className={className} />;

export const Gap = ({ w, h, mt = 0 }: { w: number | string; h: number; mt?: number }) => <Skeleton style={{ width: w, height: h, marginTop: mt }} />;

/** One choice out of a few short ones, always with one chosen. */
export function Segmented<T extends string | number>({ label, value, options, onChange, className }: { label: string; className?: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (value: T) => void }) {
  const pick = (text: string) => { const chosen = options.find((o) => String(o.value) === text); if (chosen) onChange(chosen.value); };
  return (
    <ToggleGroup type="single" className={className} aria-label={label} value={String(value)} onValueChange={pick}>
      {options.map((o) => <ToggleGroupItem key={o.value} value={String(o.value)}>{o.label}</ToggleGroupItem>)}
    </ToggleGroup>
  );
}

/** A dialog; on a phone it comes up from the bottom. The first control with `data-first` gets the focus. */
export function Modal({ title, onClose, children, wide, alert, study }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean; alert?: boolean; /** What it shows is studied, so its time counts. */ study?: boolean }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent {...(study ? { 'data-study': '' } : { 'data-not-study': '' })} role={alert ? 'alertdialog' : 'dialog'} className={wide ? 'max-w-[760px]' : undefined}
        onOpenAutoFocus={(event) => {
          const first = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-first]');
          if (first) { event.preventDefault(); first.focus({ preventScroll: true }); }
        }}>
        <div className="flex items-center justify-between">
          <DialogTitle>{title}</DialogTitle>
          {wide && <DialogClose asChild><Button type="button" variant="ghost" size="icon" aria-label="Close"><Icon name="x" /></Button></DialogClose>}
        </div>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** The cat and the name. */
export const Logotype = () => (
  // eslint-disable-next-line @next/next/no-img-element
  <><img src="/logo.svg" alt="" width={32} height={32} /><span>KiboWeb</span></>
);
