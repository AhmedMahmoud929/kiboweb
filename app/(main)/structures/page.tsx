import type { Metadata } from 'next';
import { Fresh } from '@/components/common';
import { NewText } from '@/components/structures/new-text';
import { Structures } from '@/components/structures/structures';
import { app } from '@/lib/app';
import { OWNED } from '@/lib/contract';
import { dayLabel } from '@/lib/client/format';
import { markFrame } from '@/lib/core/frame';
import { nextUp } from '@/lib/core/practice';
import { picturesOf } from '@/lib/core/pictures';
import { sourcesOf } from '@/lib/core/sources';
import { videoIn } from '@/lib/structures';

export const metadata: Metadata = { title: 'Structures' };

export default async function Page() {
  const { store } = await app();
  const texts = store.structures.texts();
  if (!texts.length) return <NewText recent={store.episodes.recent(sourcesOf(store.settings().learning))} first />;
  const all = store.structures.all();
  const [next] = nextUp(all.filter((s) => s.lesson));
  const videoOf = (textId: string) => videoIn(texts.find((t) => t.id === textId)?.video ?? null);
  return (
    <>
      <Fresh />
      <Structures
        next={next?.lesson ? { line: next.line, pictures: picturesOf(next.lesson, videoOf(next.textId)), begun: next.right > 0 } : null}
        lines={all.flatMap((s) => (s.best && s.right >= OWNED && s.lesson ? [{ id: s.id, textId: s.textId, line: markFrame(s.best, s.frame, s.lesson.card.learning) ?? s.best }] : []))}
        texts={texts.map((t) => {
          const rows = all.filter((s) => s.textId === t.id);
          return {
            id: t.id, title: t.title, when: dayLabel(t.createdAt), video: videoIn(t.video), photo: rows.find((s) => s.lesson?.card.image)?.lesson?.card.image?.url ?? null,
            state: t.status === 'ready' || t.status === 'failed' ? t.status : 'busy', owned: rows.filter((s) => s.right >= OWNED).length, total: rows.length,
          };
        })} />
    </>
  );
}
