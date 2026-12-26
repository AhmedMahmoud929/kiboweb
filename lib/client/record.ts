// The learner's own voice, to compare with the original. It stays in this page and is never sent or kept.
import type { Problem } from '../providers';
import { touch } from './clock';

export type MicTrouble = 'blocked' | 'none' | 'unsupported';
export const MIC: Record<MicTrouble, Problem> = {
  blocked: { title: 'The browser is blocking the microphone.', fix: 'Click the icon at the left of the address bar, allow Microphone, then press Shadow again.' },
  none: { title: 'No microphone was found.', fix: 'Connect one, then press Shadow again.' },
  unsupported: { title: 'This browser can’t record your voice.', fix: 'Open KiboWeb in Chrome or Edge to shadow.' },
};

/** Opens the microphone. Throws a MicTrouble. */
export async function openMic(): Promise<MediaStream> {
  if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined') throw 'unsupported' satisfies MicTrouble;
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  } catch (error) {
    throw (error instanceof DOMException && error.name === 'NotFoundError' ? 'none' : 'blocked') satisfies MicTrouble;
  }
}
export const closeMic = (mic: MediaStream | null) => mic?.getTracks().forEach((t) => t.stop());

/** Louder than a quiet room. */
const VOICE = 0.02;
const LOOK_MS = 50;
/** A stop this long means the sentence is over. */
const QUIET_MS = 1100;

/** Records until the learner has finished, about as long as the original took. Ends with null when nothing was said. Returns what stops it early. */
export function record(mic: MediaStream, expected: number, onEnd: (voice: Blob | null) => void): () => void {
  const recorder = new MediaRecorder(mic);
  const chunks: Blob[] = [];
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(mic).connect(analyser);
  const wave = new Float32Array(analyser.fftSize);
  const began = Date.now();
  let spokeAt = 0;
  let loud = 0;
  const stop = () => {
    clearInterval(timer);
    if (recorder.state !== 'inactive') recorder.stop();
  };
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(wave);
    const now = Date.now();
    if (Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length) > VOICE) { spokeAt = now; loud++; touch(); }
    const past = now - began;
    const quiet = now - spokeAt;
    if (past > expected * 2.5 || (spokeAt ? quiet > QUIET_MS && past > expected * 0.6 : past > expected * 1.5 + 1500)) stop();
  }, LOOK_MS);
  recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
  recorder.onstop = () => {
    void context.close();
    // One knock on the table is not a voice.
    onEnd(loud > 2 && chunks.length ? new Blob(chunks, { type: recorder.mimeType }) : null);
  };
  recorder.start();
  return stop;
}
