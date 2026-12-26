import type { Deps, Photo, Photos } from './deps';

const DAY = 24 * 60 * 60 * 1000;
/** How many are shown to the learner, and to the AI. */
export const PHOTO_COUNT = 8;
export const OFFERED = 10;

type Cache = Pick<Deps, 'getPhotoSearch' | 'putPhotoSearch' | 'now'>;

/** Pixabay asks that searches be cached for 24 hours; the others gain from it too. */
export async function cachedSearch(deps: Cache, source: Photos, query: string): Promise<Photo[]> {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 100);
  const key = `${source.name}: ${q}`;
  const cached = deps.getPhotoSearch(key, deps.now() - DAY);
  if (cached) return cached;
  const found = await source.search(q);
  deps.putPhotoSearch(key, found, deps.now());
  return found;
}

function usable(p: Photo): boolean {
  const ratio = p.width / p.height;
  return p.width >= 800 && ratio >= 1.1 && ratio <= 2.2;
}

/** The best result of each query on each site in turn, without near-duplicates from one author. `skip` leaves out photos already offered. Fails only when no site answered. */
export async function findPhotos(deps: Cache, sources: Photos[], queries: string[], skip = 0, count = PHOTO_COUNT): Promise<Photo[]> {
  const searches = queries.flatMap((q, i) => sources.filter((s) => i < (s.atMost ?? Infinity)).map((s) => cachedSearch(deps, s, q)));
  const settled = await Promise.allSettled(searches);
  const lists = settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value.filter(usable)] : []));
  const failure = settled.find((s) => s.status === 'rejected');
  if (lists.length === 0 && failure) throw failure.reason;

  const seen = new Set<string>();
  const out: Photo[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest && out.length < skip + count; i++) {
    for (const list of lists) {
      const photo = list[i];
      if (!photo || out.length >= skip + count) continue;
      const keys = [`id:${photo.id}`, `${photo.user}|${photo.tags}`];
      if (keys.some((k) => seen.has(k))) continue;
      keys.forEach((k) => seen.add(k));
      out.push(photo);
    }
  }
  return out.slice(skip);
}

/** Sites describe a photo by its tags or in a sentence. */
export const altOf = (p: Photo) => p.tags.split(',').slice(0, 3).map((t) => t.trim()).filter(Boolean).join(', ');
export const creditOf = (p: Photo) => `${p.user}, ${p.site}`;
