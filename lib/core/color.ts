/** The colour of a picture, as the hue and the strength of oklch(). */
export interface Tint { h: number; c: number }

const HUES = 24;
/** Below this a pixel is grey. */
const GREY = 0.04;
/** So much of a picture has to have a colour for the colour to be its own. */
const SHARE = 0.03;
const STRONGEST = 0.15;

const linear = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
function lab(red: number, green: number, blue: number): [number, number, number] {
  const [r, g, b] = [linear(red), linear(green), linear(blue)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** The colour that stands out in a picture, not the one most of it has: a red glove on white is red. Null when it is grey. `pixels` are RGBA. */
export function tintOf(pixels: ArrayLike<number>): Tint | null {
  const bins = Array.from({ length: HUES }, () => ({ weight: 0, a: 0, b: 0, c: 0, n: 0 }));
  let colored = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const [light, a, b] = lab(pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0);
    const c = Math.hypot(a, b);
    if (c < GREY || light < 0.15 || (pixels[i + 3] ?? 0) < 128) continue;
    colored++;
    const bin = bins[Math.floor(((Math.atan2(b, a) / (2 * Math.PI) + 1) % 1) * HUES)];
    if (!bin) continue;
    bin.weight += c; bin.a += a; bin.b += b; bin.c += c; bin.n++;
  }
  if (colored < (pixels.length / 4) * SHARE) return null;
  const top = bins.reduce((best, bin) => (bin.weight > best.weight ? bin : best));
  return { h: Math.round((Math.atan2(top.b, top.a) * 180) / Math.PI + 360) % 360, c: Math.round(Math.min(STRONGEST, top.c / top.n) * 1000) / 1000 };
}
