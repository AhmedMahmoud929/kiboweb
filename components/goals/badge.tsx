import type { BadgeId } from '@/lib/core/goals';
import { cn } from '@/lib/utils';

/** The light behind a badge when it is won: the middle and the edge. */
export const LIGHT: Record<BadgeId, [string, string]> = {
  'streak-3': ['#A3401C', '#2A0F0B'], 'streak-7': ['#B8341C', '#2B0C0A'], 'streak-30': ['#2A56B8', '#0B1433'], 'streak-100': ['#6A35AE', '#1B1230'],
  'hours-10': ['#8F3B2A', '#260F0C'], 'hours-50': ['#2C5C8C', '#0B1A2E'], 'hours-100': ['#2F79B0', '#0B1E33'], 'hours-200': ['#A8642A', '#22130C'],
  'words-50': ['#345CB0', '#0C1633'], 'words-100': ['#2D7A50', '#0A2117'], 'words-500': ['#A03A68', '#290E1F'],
  'reviews-100': ['#A32C3A', '#280B12'], 'reviews-1000': ['#41618E', '#0F1829'], 'aloud-50': ['#12776A', '#07211F'],
  'owned-5': ['#5A48A8', '#151030'], 'owned-20': ['#5E46B0', '#161032'], 'chapters-1': ['#A85A22', '#26140A'], 'chapters-20': ['#3B7A3A', '#0D2110'],
  'focus-30': ['#2A6E9E', '#0A1C2C'], 'full-10': ['#A06A1E', '#241706'],
  'streak-14': ['#B0481A', '#2A110A'], 'streak-60': ['#A8341E', '#210D14'], 'streak-365': ['#2F7D45', '#0A2115'],
  'hours-1': ['#A32C30', '#280C10'], 'hours-25': ['#2A6FA0', '#0A1D30'], 'hours-400': ['#4450B0', '#0F1233'],
  'words-10': ['#3E7D3A', '#0D2110'], 'words-250': ['#96601E', '#231508'], 'words-1000': ['#4A3FA8', '#120F33'],
  'reviews-25': ['#3A4C9E', '#0E1430'], 'reviews-500': ['#48509E', '#11142F'], 'reviews-5000': ['#2A7A56', '#091F17'],
  'aloud-10': ['#1E7A6A', '#08211E'], 'aloud-250': ['#A8481E', '#28100A'],
  'owned-1': ['#8A611C', '#211606'], 'owned-50': ['#2F6496', '#0B1A2C'],
  'chapters-5': ['#6238A8', '#180F30'], 'chapters-50': ['#A03260', '#280C1C'],
  'focus-15': ['#2560A0', '#0A1830'], 'focus-60': ['#1C6E8E', '#071C28'],
  'full-1': ['#33589E', '#0D1730'], 'full-30': ['#8A2A4C', '#230A15'],
  'episodes-1': ['#A5333A', '#290C11'], 'episodes-10': ['#1E7470', '#071F20'], 'episodes-50': ['#5B3FA0', '#16102E'],
  'shadowed-10': ['#A8485A', '#2A0F18'], 'shadowed-200': ['#8F5420', '#22130A'],
  'known-10': ['#A02E36', '#280B10'], 'known-100': ['#23588C', '#08182A'],
  'clean-50': ['#2C7A48', '#092014'],
};

/** Every badge is a small thing of its own, drawn in public/badges. One that is not earned yet stands there without its colours. */
export const BadgeArt = ({ id, earned, className }: { id: BadgeId; earned: boolean; className?: string }) =>
  // eslint-disable-next-line @next/next/no-img-element
  <img src={`/badges/${id}.svg`} alt="" width={172} height={172} className={cn('badge-art', !earned && 'dim', className)} />;
