'use client';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/client/api';
import type { EpisodeState, ProviderId, Whereabouts } from '@/lib/contract';
import type { Reason } from '@/lib/core/errors';
import type { Gap as Missing } from '@/lib/core/story';
import { letters } from '@/lib/core/term';
import type { Learning, Native } from '@/lib/languages';
import { problemOf } from '@/lib/providers';
import { Gap, Mixed, Own, Segmented, Trouble } from '../common';
import { Icon } from '../icon';
import { MomentPlayer } from '../structures/moment';
import { Lines } from './lines';

/** A question about an episode: one of its choices, the order of its events, or a word left out of a sentence. */
export type Asked = { kind: 'choice'; at: number } | { kind: 'order' } | { kind: 'gap'; gap: Missing };
/** Seconds around the lines, so that no word is cut off. */
const BEFORE = 0.5;
const AFTER = 0.4;

/** The line a word was left out of is known; only its meaning is asked for. */
async function find(id: string, asked: Asked, lines: { text: string }[], signal: AbortSignal): Promise<Whereabouts | null> {
  if (asked.kind !== 'gap') return api<Whereabouts>('POST', `library/${id}/where`, { question: asked.kind === 'order' ? 'order' : asked.at }, signal);
  const sentence = `${asked.gap.before}${asked.gap.word}${asked.gap.after}`.trim();
  const line = lines.findIndex((l) => letters(l.text).includes(letters(sentence)));
  if (line < 0) return null;
  const { meaning } = await api<{ meaning: string }>('POST', 'translate', { sentence: sentence.slice(0, 600) }, signal);
  return { spots: [{ first: line, last: line }], explained: meaning };
}

/** Where the episode answers a question: the moment itself, the words said in it, and why that is the answer. */
export function Where({ episode: { id, audio }, lines, asked, learning, native, terms, provider }: { episode: Pick<EpisodeState['episode'], 'id' | 'audio'>; lines: NonNullable<EpisodeState['episode']['lines']>; asked: Asked; learning: Learning; native: Native; terms: string[]; provider: ProviderId }) {
  const [found, setFound] = useState<Whereabouts | null | 'looking' | { failed: Reason | undefined }>('looking');
  const [tries, setTries] = useState(0);
  const [at, setAt] = useState(0);
  const key = JSON.stringify(asked);
  useEffect(() => {
    const control = new AbortController();
    setFound('looking');
    find(id, JSON.parse(key) as Asked, lines, control.signal).then((it) => !control.signal.aborted && setFound(it), (e: unknown) => { if (!control.signal.aborted) setFound({ failed: e instanceof ApiError ? e.reason : undefined }); });
    return () => control.abort();
  }, [id, key, lines, tries]);

  const spot = found && typeof found === 'object' && 'spots' in found ? found.spots[at] : undefined;
  const said = useMemo(() => (spot ? lines.slice(spot.first, spot.last + 1) : []), [spot, lines]);
  if (found === 'looking') return <div className="where-said" role="status"><p className="sm muted">Finding where it is said</p><Gap w="90%" h={18} mt={12} /><Gap w="65%" h={18} mt={12} /></div>;
  if (!found) return null;
  if ('failed' in found) {
    const { title, fix } = problemOf(found.failed, provider);
    return <div className="where-said"><Trouble title="The place wasn’t found." fix={`${title} ${fix}`} /><Button type="button" variant="secondary" className="mt-3" onClick={() => setTries(tries + 1)}><Icon name="retry" />Try again</Button></div>;
  }
  const [begin, end] = [said[0], said.at(-1)];
  const moment = begin && end && end.to > 0 ? { video: id, ...(audio === null ? {} : { audio }), from: Math.max(0, begin.from - BEFORE), to: end.to + AFTER } : null;
  return (
    <section className="where-said" aria-label="Where it is said">
      {found.spots.length > 1 && <Segmented label="Which one" className="spots" value={at} options={found.spots.map((_, i) => ({ value: i, label: i + 1 }))} onChange={setAt} />}
      {moment && <MomentPlayer moment={moment} open />}
      <Lines lines={said} learning={learning} terms={terms} now={-1} onPlay={null} />
      <Own native={native}><Mixed text={found.explained} card={{ learning, native }} /></Own>
    </section>
  );
}
