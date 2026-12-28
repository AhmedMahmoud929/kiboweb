// Takes the voice out of a song with Demucs (htdemucs). The network looks at the sound and at its spectrum; both are prepared here, and what it answers is put together again.

export const RATE = 44_100;
const SIZE = 4096;
const HOP = 1024;
const BINS = SIZE / 2;
/** The network was trained on pieces of 7.8 seconds, and takes no other length. */
export const PIECE = 343_980;
const FRAMES = Math.ceil(PIECE / HOP);
/** Where the first frame begins, before the sound. */
const EARLY = 1536;
/** Neighbouring pieces share a quarter, so that no seam is heard. */
const STRIDE = Math.floor(PIECE * 0.75);
/** Drums, bass, the rest, then the voice. */
const VOICE = 3;
const SCALE = Math.sqrt(SIZE);

export type Stereo = [Float32Array, Float32Array];
export interface Inputs { mix: { data: Float32Array; dims: number[] }; spectrum: { data: Float32Array; dims: number[] } }
export interface Outputs { spectrum: Float32Array; wave: Float32Array }
export type Network = (inputs: Inputs) => Promise<Outputs>;

const HANN = Float32Array.from({ length: SIZE }, (_, i) => 0.5 * (1 - Math.cos((2 * Math.PI * i) / SIZE)));
const COS = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / SIZE));
const SIN = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / SIZE));
const TURNED = Uint16Array.from({ length: SIZE }, (_, i) => { let r = 0; for (let bit = 1, n = i; bit < SIZE; bit <<= 1, n >>= 1) r = (r << 1) | (n & 1); return r; });

/** In place. `sign` is -1 for the transform and 1 for the way back, which is not divided by the size. */
export function transform(re: Float64Array, im: Float64Array, sign: 1 | -1): void {
  for (let i = 0; i < SIZE; i++) {
    const j = TURNED[i]!;
    if (j <= i) continue;
    const a = re[i]!; re[i] = re[j]!; re[j] = a;
    const b = im[i]!; im[i] = im[j]!; im[j] = b;
  }
  for (let half = 1; half < SIZE; half <<= 1) {
    const step = SIZE / (half * 2);
    for (let start = 0; start < SIZE; start += half * 2) {
      for (let k = 0; k < half; k++) {
        const c = COS[k * step]!;
        const s = sign * SIN[k * step]!;
        const p = start + k;
        const q = p + half;
        const x = re[q]! * c - im[q]! * s;
        const y = re[q]! * s + im[q]! * c;
        re[q] = re[p]! - x; im[q] = im[p]! - y;
        re[p] = re[p]! + x; im[p] = im[p]! + y;
      }
    }
  }
}

const mirrored = (i: number) => (i < 0 ? -i : i >= PIECE ? 2 * PIECE - 2 - i : i);

/** The spectrum of a piece: the real and the imaginary part of each side, by frequency and time. */
export function spectrumOf([left, right]: Stereo): Float32Array {
  const out = new Float32Array(4 * BINS * FRAMES);
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  for (let t = 0; t < FRAMES; t++) {
    for (let i = 0; i < SIZE; i++) {
      const at = mirrored(t * HOP - EARLY + i);
      // Both sides go through one transform, one as the real and one as the imaginary part.
      re[i] = (left[at]! * HANN[i]!) / SCALE;
      im[i] = (right[at]! * HANN[i]!) / SCALE;
    }
    transform(re, im, -1);
    for (let f = 0; f < BINS; f++) {
      const g = (SIZE - f) % SIZE;
      const at = f * FRAMES + t;
      out[at] = (re[f]! + re[g]!) / 2;
      out[at + BINS * FRAMES] = (im[f]! - im[g]!) / 2;
      out[at + 2 * BINS * FRAMES] = (im[f]! + im[g]!) / 2;
      out[at + 3 * BINS * FRAMES] = (re[g]! - re[f]!) / 2;
    }
  }
  return out;
}

const WEIGHT = (() => {
  const sum = new Float32Array(PIECE);
  // Two empty frames on each side count as well: the network was trained that way.
  for (let t = -2; t < FRAMES + 2; t++) for (let i = 0; i < SIZE; i++) {
    const at = t * HOP - EARLY + i;
    if (at >= 0 && at < PIECE) sum[at] = sum[at]! + HANN[i]! * HANN[i]!;
  }
  return sum;
})();

/** The way back from a spectrum to the sound. */
export function soundOf(spectrum: Float32Array, from = 0): Stereo {
  const out: Stereo = [new Float32Array(PIECE), new Float32Array(PIECE)];
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  const block = BINS * FRAMES;
  for (let t = 0; t < FRAMES; t++) {
    re[BINS] = 0; im[BINS] = 0;
    for (let f = 0; f < BINS; f++) {
      const at = from + f * FRAMES + t;
      const [lr, li, rr, ri] = [spectrum[at]!, f && spectrum[at + block]!, spectrum[at + 2 * block]!, f && spectrum[at + 3 * block]!];
      re[f] = lr - ri; im[f] = li + rr;
      if (f) { re[SIZE - f] = lr + ri; im[SIZE - f] = rr - li; }
    }
    transform(re, im, 1);
    for (let i = 0; i < SIZE; i++) {
      const at = t * HOP - EARLY + i;
      if (at < 0 || at >= PIECE) continue;
      out[0][at] = out[0][at]! + (re[i]! * HANN[i]!) / SCALE;
      out[1][at] = out[1][at]! + (im[i]! * HANN[i]!) / SCALE;
    }
  }
  for (const side of out) for (let i = 0; i < PIECE; i++) side[i] = side[i]! / WEIGHT[i]!;
  return out;
}

export const piecesIn = (length: number) => Math.max(1, Math.ceil(length / STRIDE));

/** The voice of a whole song, at 44.1 kHz. Tells after each piece how many are done. */
export async function voiceOf(song: Stereo, network: Network, onPiece: (done: number, all: number) => void = () => {}): Promise<Stereo> {
  const length = song[0].length;
  // As loud as the songs the network knows.
  let mean = 0;
  for (let i = 0; i < length; i++) mean += (song[0][i]! + song[1][i]!) / 2 / length;
  let spread = 0;
  for (let i = 0; i < length; i++) spread += ((song[0][i]! + song[1][i]!) / 2 - mean) ** 2 / length;
  const loud = Math.sqrt(spread) || 1;
  const out: Stereo = [new Float32Array(length), new Float32Array(length)];
  const weights = new Float32Array(length);
  const all = piecesIn(length);
  for (let n = 0; n < all; n++) {
    const offset = n * STRIDE;
    const size = Math.min(PIECE, length - offset);
    // A short last piece stands in the middle, with what comes before it.
    const start = offset - Math.floor((PIECE - size) / 2);
    const piece = song.map((side) => Float32Array.from({ length: PIECE }, (_, i) => { const x = side[start + i]; return x === undefined ? 0 : (x - mean) / loud; })) as Stereo;
    const mix = new Float32Array(2 * PIECE);
    mix.set(piece[0]); mix.set(piece[1], PIECE);
    const { spectrum, wave } = await network({ mix: { data: mix, dims: [1, 2, PIECE] }, spectrum: { data: spectrumOf(piece), dims: [1, 4, BINS, FRAMES] } });
    const tones = soundOf(spectrum, VOICE * 4 * BINS * FRAMES);
    for (let i = 0; i < size; i++) {
      const weight = Math.min(i + 1, PIECE - i);
      const at = offset - start + i;
      for (const side of [0, 1] as const) out[side][offset + i] = out[side][offset + i]! + weight * (tones[side][at]! + wave[(VOICE * 2 + side) * PIECE + at]!);
      weights[offset + i] = weights[offset + i]! + weight;
    }
    onPiece(n + 1, all);
  }
  for (const side of out) for (let i = 0; i < length; i++) side[i] = (side[i]! / weights[i]!) * loud + mean;
  return out;
}
