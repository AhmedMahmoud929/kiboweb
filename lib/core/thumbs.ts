// Finds the video of a podcast's episode on the show's own YouTube channel, for its picture.
import { tokens } from './words';

interface Titled { title: string; seconds: number }
/** The sound of a podcast and its video differ by an intro or an advert, not by more. */
const CLOSE = 10;
const NEAR = 40;
/** A short of an episode is not the episode. */
const SHORTEST = 100;

/** For each episode, the place of its video among `videos`, or null. The titles are often written anew for YouTube, so rare words count for more than common ones, and the length helps to decide. */
export function matchVideos(episodes: Titled[], videos: Titled[]): (number | null)[] {
  const words = (title: string) => new Set(tokens(title).filter((w) => w.length > 2 && !/^\d+$/.test(w)));
  const mine = episodes.map((e) => words(e.title));
  const theirs = videos.map((v) => words(v.title));
  const seen = new Map<string, number>();
  for (const set of [...mine, ...theirs]) for (const w of set) seen.set(w, (seen.get(w) ?? 0) + 1);
  const all = mine.length + theirs.length;
  // A word that is in every tenth title belongs to the show, not to the episode.
  const weigh = (set: Iterable<string>) => [...set].reduce((sum, w) => { const n = seen.get(w) ?? 1; return n > 6 && n > all / 10 ? sum : sum + Math.log(all / n); }, 0);
  const weights = { mine: mine.map(weigh), theirs: theirs.map(weigh) };
  // One word that many episodes share, such as “grammar”, proves nothing.
  const rare = Math.log(all / 2) * 0.8;
  const pairs = episodes.flatMap((episode, e) => videos.flatMap((video, v) => {
    if (video.seconds < SHORTEST) return [];
    const common = weigh([...(mine[e] ?? [])].filter((w) => theirs[v]?.has(w)));
    if (common < rare) return [];
    const [a, b] = [weights.mine[e] ?? 0, weights.theirs[v] ?? 0];
    const same = common / (a + b - common);
    const apart = Math.abs(episode.seconds - video.seconds);
    const right = (same >= 0.6 && apart <= episode.seconds * 0.15) || (apart <= NEAR && same >= 0.35) || (apart <= CLOSE && same >= 0.15);
    return right ? [{ e, v, score: same + (apart <= CLOSE ? 0.4 : apart <= NEAR ? 0.2 : 0) }] : [];
  })).sort((x, y) => y.score - x.score);
  const found = episodes.map((): number | null => null);
  const taken = new Set<number>();
  for (const { e, v } of pairs) if (found[e] === null && !taken.has(v)) { found[e] = v; taken.add(v); }
  return found;
}
