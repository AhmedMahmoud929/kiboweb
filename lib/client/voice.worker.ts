// Runs the network that finds the voice, away from the page. It uses the graphics card where the browser allows it, and the processor otherwise.
import * as ort from 'onnxruntime-web/webgpu';
import { voiceOf, type Network, type Stereo } from '../core/voice';

const HERE = '/api/studio/engine';
export type FromWorker = { kind: 'piece'; done: number; all: number; card: boolean } | { kind: 'done'; voice: Stereo } | { kind: 'failed'; message: string };
const tell = (message: FromWorker, moved: Transferable[] = []) => (self as unknown as Worker).postMessage(message, moved);

ort.env.wasm.wasmPaths = { mjs: `${location.origin}${HERE}/ort-wasm-simd-threaded.asyncify.mjs`, wasm: `${location.origin}${HERE}/ort-wasm-simd-threaded.asyncify.wasm` };
// Half of the cores, so that the computer can still be used.
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(8, Math.ceil(navigator.hardwareConcurrency / 2))) : 1;

async function open(network: Uint8Array, card: boolean): Promise<{ run: Network; close: () => Promise<void> }> {
  const session = await ort.InferenceSession.create(network, { executionProviders: card ? ['webgpu'] : ['wasm'] });
  const [mix = '', spectrum = ''] = session.inputNames;
  const [tones = '', wave = ''] = session.outputNames;
  return {
    async run(given) {
      const out = await session.run({ [mix]: new ort.Tensor('float32', given.mix.data, given.mix.dims), [spectrum]: new ort.Tensor('float32', given.spectrum.data, given.spectrum.dims) });
      const answer = { spectrum: (await out[tones]?.getData()) as Float32Array, wave: (await out[wave]?.getData()) as Float32Array };
      for (const tensor of Object.values(out)) tensor.dispose();
      // Some graphics cards answer with nothing that can be heard.
      for (let i = 0; i < answer.wave.length; i += 997) if (!Number.isFinite(answer.wave[i])) throw new Error('The graphics card gave no sound');
      return answer;
    },
    close: () => session.release(),
  };
}

self.onmessage = async ({ data: song }: MessageEvent<Stereo>) => {
  try {
    const reply = await fetch(`${HERE}/network`);
    if (!reply.ok) throw new Error('The network isn’t here');
    const network = new Uint8Array(await reply.arrayBuffer());
    const work = async (card: boolean) => {
      const { run, close } = await open(network, card);
      try { return await voiceOf(song, run, (done, all) => tell({ kind: 'piece', done, all, card })); } finally { await close().catch(() => {}); }
    };
    const card = Boolean((navigator as { gpu?: unknown }).gpu);
    const voice = await (card ? work(true).catch((error: unknown) => { console.warn(error); return work(false); }) : work(false));
    tell({ kind: 'done', voice }, [voice[0].buffer, voice[1].buffer]);
  } catch (error) {
    tell({ kind: 'failed', message: error instanceof Error ? error.message : String(error) });
  }
};
