import type { CardData, CardImage, Situation } from '../contract';

/** Kept in `credit`, to know a drawing from a photo. */
export const DRAWN = 'KiboWeb drawing';
const EMOJI = new RegExp('^\\p{RGI_Emoji}$', 'v');
const PLAIN = ['💭', '💬'];
const GROUNDS = [['#dfeee3', '#c3dfcc'], ['#e6ecf7', '#cbd8ee'], ['#f6ebdc', '#ecd8bb'], ['#f1e6f2', '#dfcbe3'], ['#dff0f1', '#bfdfe2']] as const;
const WIDTH = 1200;
/** `card` fills the frame of a photo. `strip` is for above a situation: a wide window shows only the middle of it, so what is drawn is small and stays there. */
const SHAPES = { card: { height: 675, size: 200, at: 330, hill: 470 }, strip: { height: 400, size: 84, at: 200, hill: 262 } } as const;

const hash = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const onlyEmoji = (symbols: string[]) => symbols.map((s) => s.trim()).filter((s) => EMOJI.test(s)).slice(0, 3);

/** A calm picture made of a few emoji. It is always possible, so no card is left without a picture. Nothing from outside gets into it but emoji. */
export function draw(term: string, symbols: string[], shape: keyof typeof SHAPES = 'card'): string {
  const { height: HEIGHT, size: SIZE, at, hill: ground } = SHAPES[shape];
  const real = onlyEmoji(symbols);
  const shown = real.length ? real : PLAIN;
  const seed = hash(term);
  const [light, deep] = GROUNDS[seed % GROUNDS.length] ?? GROUNDS[0];
  const step = SIZE * 1.3;
  const left = WIDTH / 2 - ((shown.length - 1) * step) / 2;
  const each = shown.map((s, i) => {
    const x = left + i * step;
    const tilt = shown.length > 1 ? (i % 2 ? 5 : -5) : 0;
    return `<ellipse cx="${x}" cy="${at + SIZE * 0.625}" rx="${SIZE * 0.43}" ry="${SIZE * 0.06}" fill="#1d3b2a" opacity=".13"/><text x="${x}" y="${at}" font-size="${SIZE}" text-anchor="middle" dominant-baseline="central" transform="rotate(${tilt} ${x} ${at})">${s}</text>`;
  }).join('');
  const hill = ground + (seed % 5) * 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif"><rect width="${WIDTH}" height="${HEIGHT}" fill="${light}"/><circle cx="${200 + (seed % 7) * 130}" cy="130" r="190" fill="#fff" opacity=".45"/><path d="M0 ${hill}Q300 ${hill - 70} 620 ${hill - 8}T1200 ${hill - 34}V${HEIGHT}H0Z" fill="${deep}"/>${each}</svg>`;
}

/** Whether the learner chose this picture. Uploads and links from before that was noted name no photo site. */
export const isOwn = ({ own, credit }: CardImage) => own ?? (credit !== DRAWN && !credit.includes(', '));

/** The picture above a situation: the one the learner chose for the card, or that of this situation, or that of the card. A drawing shows this very moment, once it is known what to draw for it. */
export function pictureAt({ image, term }: Pick<CardData, 'image' | 'term'>, { emoji, image: its }: Situation): CardImage | null {
  const shown = image && isOwn(image) ? image : (its ?? image);
  if (shown?.credit !== DRAWN || !emoji || !onlyEmoji(emoji).length) return shown;
  return { ...shown, url: `data:image/svg+xml,${encodeURIComponent(draw(term, emoji, 'strip'))}` };
}
