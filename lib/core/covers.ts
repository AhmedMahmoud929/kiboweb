import { z } from 'zod';
import type { CoverFound } from '../contract';

/** Letters and numbers only, to compare names. */
export const plain = (text: string) => text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** "Name (feat. X) [Explicit]" and "Name FT. X" are both "Name". */
export const bareTitle = (title: string) => title.replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+(?:ft|feat|featuring)\b.*$/i, '').replace(/\s+-\s+(?:\d{4}\s+)?remaster.*$/i, '').trim() || title.trim();
/** The first of several artists. */
export const firstArtist = (artist: string) => artist.replace(/\s*(?:,|;|\/|\b(?:ft|feat|featuring)\b).*$/i, '').trim();

const Recordings = z.object({
  recordings: z.array(z.object({
    title: z.string(), length: z.number().nullish(),
    releases: z.array(z.object({
      id: z.uuid(), title: z.string(), date: z.string().nullish(), status: z.string().nullish(),
      'release-group': z.object({ id: z.uuid(), title: z.string().nullish(), 'secondary-types': z.array(z.string()).nullish() }),
    }).catch(null as never)).nullish(),
  })),
});

/** The albums and singles a song is on, the likeliest first: official ones before collections and concerts, then where a recording of this length is, then the oldest. */
export function coversIn(data: unknown, { title, seconds }: { title: string; seconds: number }): CoverFound[] {
  const read = Recordings.safeParse(data);
  if (!read.success) return [];
  const wanted = plain(bareTitle(title));
  const found = new Map<string, CoverFound & { score: number; date: string }>();
  for (const { title: name, length, releases } of read.data.recordings) {
    if (plain(bareTitle(name)) !== wanted) continue;
    const away = seconds && length ? Math.abs(length / 1000 - seconds) : 20;
    for (const release of releases ?? []) {
      if (!release) continue;
      const { id, date, status, 'release-group': group } = release;
      const score = (status === 'Official' ? 0 : 100) + (group['secondary-types']?.length ? 50 : 0) + (away <= 3 ? 0 : away <= 15 ? 5 : 20);
      const made = { release: id, group: group.id, title: release.title, year: date?.slice(0, 4) ?? '', score, date: date || '9999' };
      const old = found.get(group.id);
      if (!old || made.score < old.score || (made.score === old.score && made.date < old.date)) found.set(group.id, made);
    }
  }
  return [...found.values()].sort((a, b) => a.score - b.score || a.date.localeCompare(b.date)).map(({ release, group, title: name, year }) => ({ release, group, title: name, year }));
}

/** Where the picture is. Not every edition has one of its own, so the album's comes second. */
export const coverAt = ({ release, group }: Pick<CoverFound, 'release' | 'group'>, size: 250 | 500): [string, string] =>
  [`https://coverartarchive.org/release/${release}/front-${size}`, `https://coverartarchive.org/release-group/${group}/front-${size}`];
