import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppError } from './core/errors';

export const MAX_IMAGE = 8 * 1024 * 1024;
const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };

/** The type is read from the bytes: what a site or a file name says can be wrong. */
function typeOf(b: Uint8Array): string | null {
  const text = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (text(1, 4) === 'PNG') return 'png';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'webp';
  if (text(0, 4) === 'GIF8') return 'gif';
  return null;
}

export function photoFiles(dir: string, send: typeof fetch = fetch) {
  const keep = (bytes: Uint8Array, type: string): string => {
    const name = `${createHash('sha256').update(bytes).digest('hex').slice(0, 24)}.${type}`;
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), bytes);
    return `/api/photos/${name}`;
  };
  const save = (bytes: Uint8Array): string => {
    const type = typeOf(bytes);
    if (!type) throw new AppError('bad_request', 'That file isn’t a photo. Use a JPEG, PNG, WebP or GIF.');
    if (bytes.byteLength > MAX_IMAGE) throw new AppError('bad_request', 'That photo is larger than 8 MB.');
    return keep(bytes, type);
  };
  return {
    save,
    /** Only for drawings put together here, from parts that are known: a drawing from outside could carry a script. */
    saveDrawing: (svg: string) => keep(Buffer.from(svg), 'svg'),
    async saveFrom(url: string): Promise<string> {
      if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) throw new AppError('bad_request', 'That isn’t a web address. It should start with https://');
      const response = await send(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
      if (!response?.ok || !response.body) throw new AppError('unavailable', 'That address didn’t give a photo. Try another one.');
      if (response.headers.get('content-type')?.startsWith('text/html')) throw new AppError('bad_request', 'That link opens a page, not a photo. Right-click the photo, choose Copy image address, and paste that.');
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.byteLength;
        if (size > MAX_IMAGE) throw new AppError('bad_request', 'That photo is larger than 8 MB.');
        chunks.push(chunk);
      }
      return save(Buffer.concat(chunks));
    },
    read(name: string): { type: string; bytes: Buffer<ArrayBuffer> } {
      const type = TYPES[/^[0-9a-f]{24}\.(jpg|png|webp|gif|svg)$/.exec(name)?.[1] ?? ''];
      if (!type) throw new AppError('not_found', 'no such photo');
      try {
        return { type, bytes: readFileSync(join(dir, name)) };
      } catch {
        throw new AppError('not_found', 'no such photo');
      }
    },
  };
}
