import { usePathname, useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { api, messageOf } from '@/lib/client/api';
import { flush } from '@/lib/client/clock';
import { hush } from '@/lib/client/voice';
import type { Profile } from '@/lib/contract';
import { LEARNING_INFO, type Learning } from '@/lib/languages';
import { useShell } from '../shell';

export type OwnOf = Pick<Profile, 'learning' | 'native' | 'home' | 'level' | 'goal' | 'goalHours'>;
/** Pages that every language has. A word or a story belongs to one language only. */
const SHARED: ReadonlySet<string> = new Set(['/', '/words', '/talk', '/library', '/structures', '/stories', '/progress', '/usage', '/settings', '/add']);

/** Changes the language being learned, and the list of them. Each one says what happened. */
export function useLanguages() {
  const router = useRouter();
  const path = usePathname();
  const { toast, refreshBatch } = useShell();
  const arrive = useCallback(() => {
    hush();
    refreshBatch();
    if (!SHARED.has(path)) router.push('/');
    router.refresh();
  }, [path, router, refreshBatch]);
  const fail = (e: unknown) => { toast(messageOf(e)); throw e; };
  const nameOf = (learning: Learning) => LEARNING_INFO[learning].name;
  return {
    /** The minutes so far belong to the language before. */
    async go(learning: Learning) {
      try {
        await flush();
        await api('PATCH', 'settings', { learning });
        arrive();
      } catch (e) {
        toast(messageOf(e));
      }
    },
    create: async (own: OwnOf) => { await flush(); await api('POST', 'profiles', own).catch(fail); arrive(); toast(`You’re learning ${nameOf(own.learning)} now`); },
    edit: async (own: OwnOf) => { await api('PATCH', 'profiles', own).catch(fail); router.refresh(); toast(`${nameOf(own.learning)} saved`); },
    remove: async (learning: Learning) => {
      await flush();
      await api('DELETE', 'profiles', { learning }).catch(fail);
      arrive();
      toast(`${nameOf(learning)} deleted`, { label: 'Undo', run: () => void api('POST', 'profiles', { do: 'back' }).then(() => { router.refresh(); toast(`${nameOf(learning)} is back`); }, (e: unknown) => toast(messageOf(e))) });
    },
  };
}
