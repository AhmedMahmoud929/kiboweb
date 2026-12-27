// Official, embeddable YouTube videos of TV shows and cartoons, for the English library.
// Each id was checked on its watch page and with YouTube's oEmbed: the video is public, named, and allows embedding.
import type { SeriesId } from '../contract';

export const SERIES_INFO: Record<SeriesId, { name: string }> = {
  friends: { name: 'Friends' },
  adventure: { name: 'Adventure Time' },
  peppa: { name: 'Peppa Pig' },
  bluey: { name: 'Bluey' },
};

export interface ShowVideo {
  id: string;
  series: SeriesId;
  title: string;
  seconds: number;
  about: string;
  page: string;
}

/** A small set from the shows' own channels. Full catalogues stay on YouTube. */
export const SHOW_VIDEOS: ShowVideo[] = [
  { id: 'jFlzE6tg0S8', series: 'friends', title: 'They Don’t Know That We Know They Know We Know | Friends', seconds: 133, about: 'Phoebe finds out about Monica and Chandler. From the official Friends channel.', page: 'https://www.youtube.com/watch?v=jFlzE6tg0S8' },
  { id: '8wlr0Yslj6U', series: 'friends', title: 'The One Where Chandler Spends Christmas in Tulsa | Friends', seconds: 285, about: 'Chandler is stuck at work over Christmas. From the official Friends channel.', page: 'https://www.youtube.com/watch?v=8wlr0Yslj6U' },
  { id: 'VPN1dMbKXq8', series: 'friends', title: 'Professor Ross Gets Caught Faking a British Accent | Friends', seconds: 308, about: 'Ross tries a British accent in his first lecture. From the official Friends channel.', page: 'https://www.youtube.com/watch?v=VPN1dMbKXq8' },
  { id: 'fb8yBTHUSXQ', series: 'adventure', title: 'Slumber Party Panic | Adventure Time | Cartoon Network', seconds: 480, about: 'Finn must keep a promise to Princess Bubblegum. From the official Adventure Time channel.', page: 'https://www.youtube.com/watch?v=fb8yBTHUSXQ' },
  { id: '5se38CHCeWQ', series: 'adventure', title: 'The Duke | Adventure Time | Cartoon Network', seconds: 478, about: 'Finn hunts the Duke of Nuts. From the official Adventure Time channel.', page: 'https://www.youtube.com/watch?v=5se38CHCeWQ' },
  { id: 'ZbCnqjVBVeY', series: 'adventure', title: 'Mystery Train – Finn’s Birthday Whodunit | Adventure Time | Cartoon Network', seconds: 241, about: 'A train ride turns into a mystery on Finn’s birthday. From the official Adventure Time channel.', page: 'https://www.youtube.com/watch?v=ZbCnqjVBVeY' },
  { id: 'hWdLhB2okqA', series: 'peppa', title: 'Peppa Pig Minisodes | Swimming with Peppa and George Family Kids Cartoon', seconds: 312, about: 'Peppa and George go swimming. From the official Peppa Pig channel.', page: 'https://www.youtube.com/watch?v=hWdLhB2okqA' },
  { id: 'rnAsh-0mWYA', series: 'peppa', title: 'Peppa’s Christmas Special - Santa is Here!| Peppa Pig Official Minisodes | Family Kids Cartoon', seconds: 618, about: 'Peppa and George wait for Father Christmas. From the official Peppa Pig channel.', page: 'https://www.youtube.com/watch?v=rnAsh-0mWYA' },
  { id: 'PNQL3kP-1kk', series: 'peppa', title: 'Peppa Pig Travels to the Space | Peppa Pig Official | Family Kids Cartoon', seconds: 872, about: 'Peppa goes on a trip to space. From the official Peppa Pig channel.', page: 'https://www.youtube.com/watch?v=PNQL3kP-1kk' },
  { id: 'MmuDI7lbJpk', series: 'bluey', title: 'The Beach | Full Episode | Bluey', seconds: 420, about: 'Bluey runs to catch up with Mum on the beach. From the official Bluey channel.', page: 'https://www.youtube.com/watch?v=MmuDI7lbJpk' },
  { id: '3-JaRuTxlaU', series: 'bluey', title: 'Bingo | Season 2 Full Episode | Bluey', seconds: 420, about: 'Bingo learns to play by herself. From the official Bluey channel.', page: 'https://www.youtube.com/watch?v=3-JaRuTxlaU' },
  { id: 'e8ULi9CC6os', series: 'bluey', title: 'Dad Baby | Full Episode | Bluey', seconds: 420, about: 'Dad plays at having a baby. From the official Bluey channel.', page: 'https://www.youtube.com/watch?v=e8ULi9CC6os' },
];
