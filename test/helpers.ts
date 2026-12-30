import type { CardData, PromptKind } from '../lib/contract';
import type { Ai, AiCall, Deps, Photo } from '../lib/core/deps';

const situation = (when: string, kind: PromptKind = 'moment') => ({
  kind,
  ask: { native: `الاجتماع ${when} والعميل طلب ميعاد تاني.`, target: 'The client wants another day. Tell your manager the meeting has to move.' },
  task: 'قول لمديرك.',
  answer: 'We need to *postpone* the meeting to Monday.',
  words: [{ target: 'need to', native: 'محتاجين' }, { target: 'meeting', native: 'اجتماع' }],
});
export const written = {
  ipa: '/poʊstˈpoʊn/', short: { native: 'يأجّل', target: 'delay' }, meaning: { native: 'يخلّي حاجة تحصل بعد ميعادها', target: 'to move something to a later time' },
  example: 'They had to *postpone* the match because of the rain.', phrases: ['postpone a meeting', 'postpone a trip', 'postpone until Monday'], tip: null,
  situations: [situation('بكرة'), situation('النهاردة', 'write'), situation('بعد ساعة', 'translate')],
  facts: { type: 'verb' as const, cefr: 'B1' as const, topic: 'work' as const, register: 'neutral' as const, common: 'common' as const, family: ['postponement'] },
  worth: { verdict: 'learn' as const, why: 'بتتقال في الشغل كل يوم.', instead: null },
};
export const plan = {
  known: true, term: 'postpone', suggestion: null, pos: 'verb', gloss: 'move to a later time',
  queries: ['rain stadium', 'empty stadium', 'rain'], backupQueries: ['calendar', 'clock'],
};
export const card: CardData = { ...written, learning: 'en', native: 'arz', term: 'postpone', level: 'B1', pos: 'verb', gloss: plan.gloss, image: null, queries: [...plan.queries, ...plan.backupQueries] };

const photo = (id: string): Photo => ({ id, site: 'Pixabay', page: `https://pixabay.com/${id}`, tags: id, previewUrl: `p/${id}`, largeUrl: `l/${id}`, width: 1200, height: 800, user: 'ann' });

/** Answers from lists, by tool; the last answer of a list repeats. */
export function fake(replies: Record<string, unknown[]>, photos = true) {
  const calls: AiCall[] = [];
  const saved: string[] = [];
  const ai: Ai = async (call) => {
    calls.push(call);
    const list = replies[call.toolName] ?? [];
    const data = list.length > 1 ? list.shift() : list[0];
    if (data instanceof Error) throw data;
    return { data, model: 'fake', inputTokens: 1, outputTokens: 1 };
  };
  const deps: Deps = {
    ai, sees: () => true,
    photos: photos ? [{ name: 'Pixabay', search: async (q) => [photo(`${q}-1`), photo(`${q}-2`)] }] : [], morePhotos: [],
    preview: async () => ({ mediaType: 'image/jpeg', base64: 'AA==' }), saveDrawing: () => '/api/photos/drawn.svg',
    savePhoto: async (url) => (saved.push(url), '/api/photos/x.jpg'),
    getPhotoSearch: () => null, putPhotoSearch: () => {}, now: () => 0,
  };
  return { ai, deps, calls, saved };
}
