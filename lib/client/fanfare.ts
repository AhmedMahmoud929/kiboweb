/** Semitones above the first badge: each one after it starts a little higher. */
const CLIMB = [0, 2, 4, 7, 9, 12];
const FIRST_NOTE = 523.25;
/** A major chord going up: when each note comes, in seconds, and how far above the first it is. */
const NOTES: [at: number, up: number][] = [[0, 0], [0.09, 4], [0.18, 7], [0.3, 12]];
/** What makes a bell of a tone: how many times higher, how loud, and how long it rings. */
const BELL: [times: number, loud: number, rings: number][] = [[1, 1, 1.4], [2, 0.35, 0.8], [3.01, 0.16, 0.4], [5.02, 0.06, 0.18]];
const LOUD = 0.11;

let context: AudioContext | null = null;

/** A short bright chime for a badge, the `nth` in a row. Made here, so there is no file to load. Returns what ends it. */
export function fanfare(nth = 0): () => void {
  if (typeof AudioContext === 'undefined') return () => {};
  const audio = (context ??= new AudioContext());
  const out = audio.createGain();
  out.connect(audio.destination);
  let over = false;
  const play = () => {
    if (over) return;
    const start = audio.currentTime + 0.04;
    const root = FIRST_NOTE * 2 ** ((CLIMB[Math.min(nth, CLIMB.length - 1)] ?? 0) / 12);
    for (const [at, up] of NOTES)
      for (const [times, loud, rings] of BELL) {
        const tone = audio.createOscillator();
        const volume = audio.createGain();
        const from = start + at;
        // The last note stays longest.
        const until = from + rings * (up === 12 ? 1.3 : 0.7);
        tone.frequency.value = root * 2 ** (up / 12) * times;
        volume.gain.setValueAtTime(0, from);
        volume.gain.linearRampToValueAtTime(LOUD * loud, from + 0.008);
        volume.gain.exponentialRampToValueAtTime(0.0001, until);
        tone.connect(volume).connect(out);
        tone.start(from);
        tone.stop(until);
      }
  };
  // A page that was only just opened may stay silent until the first click or key.
  if (audio.state === 'running') play();
  else void audio.resume().then(play, () => {});
  return () => {
    over = true;
    out.gain.setTargetAtTime(0, audio.currentTime, 0.05);
    setTimeout(() => out.disconnect(), 400);
  };
}
