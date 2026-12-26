import { z } from 'zod';
import type { Photo, Photos } from './deps';
import { AppError } from './errors';

type Send = typeof fetch;
const MAX_IMAGE = 8 * 1024 * 1024;
const PER_SEARCH = '20';
/** Wikimedia asks programs to say what they are. */
const AGENT = 'KiboWeb/1.0 (personal study app on one computer)';
/** Where previews may come from. */
const HOSTS = ['pixabay.com', 'images.pexels.com', 'upload.wikimedia.org', 'api.openverse.org'];

/** Downloads the preview of a photo. Refuses other hosts, other content and anything oversized. */
export async function fetchImage(url: string, send: Send = fetch): Promise<{ mediaType: string; bytes: Uint8Array<ArrayBuffer> }> {
  const { protocol, hostname } = new URL(url);
  if (protocol !== 'https:' || !HOSTS.some((h) => hostname === h || hostname.endsWith(`.${h}`))) throw new AppError('unavailable', 'image is on an unknown site');
  const response = await send(url, { headers: { 'user-agent': AGENT }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  const mediaType = response?.headers.get('content-type')?.split(';')[0] ?? '';
  if (!response?.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(mediaType)) throw new AppError('unavailable', 'image download failed');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > MAX_IMAGE) throw new AppError('unavailable', 'image is too large');
  return { mediaType, bytes };
}
export const previewWith = (send: Send = fetch) => async (photo: Photo) => {
  const { mediaType, bytes } = await fetchImage(photo.previewUrl, send);
  return { mediaType, base64: Buffer.from(bytes).toString('base64') };
};

/** One search. Errors are rewritten because fetch can quote the address, and it can hold a key. */
async function ask<S extends z.ZodType>(send: Send, address: string, params: Record<string, string>, headers: Record<string, string>, shape: S): Promise<z.infer<S>> {
  const response = await send(`${address}?${new URLSearchParams(params)}`, { headers, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  // 429 means too many searches, and not a wrong key.
  if (!response?.ok) throw new AppError('unavailable', `photo search failed (${response?.status ?? 'network'})`, response && [400, 401, 403].includes(response.status) ? 'bad_key' : 'offline');
  const parsed = shape.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new AppError('unavailable', 'photo search had an unknown shape');
  return parsed.data;
}

const PixabayHits = z.object({
  hits: z.array(z.object({
    id: z.number(), pageURL: z.string(), tags: z.string(), webformatURL: z.string(), largeImageURL: z.string(), imageWidth: z.number(), imageHeight: z.number(), user: z.string(),
    isAiGenerated: z.boolean().optional(), isLowQuality: z.boolean().optional(),
  })),
});
export const createPixabay = (key: string, send: Send = fetch): Photos => ({
  name: 'Pixabay',
  async search(q) {
    const { hits } = await ask(send, 'https://pixabay.com/api/', { key, q, image_type: 'photo', orientation: 'horizontal', safesearch: 'true', min_width: '800', per_page: PER_SEARCH }, {}, PixabayHits);
    return hits.filter((h) => !h.isAiGenerated && !h.isLowQuality).map((h) => ({
      id: String(h.id), site: 'Pixabay', page: h.pageURL, tags: h.tags, previewUrl: h.webformatURL, largeUrl: h.largeImageURL, width: h.imageWidth, height: h.imageHeight, user: h.user,
    }));
  },
});

const PexelsPhotos = z.object({
  photos: z.array(z.object({ id: z.number(), url: z.string(), alt: z.string().nullish(), width: z.number(), height: z.number(), photographer: z.string(), src: z.object({ medium: z.string(), large2x: z.string() }) })),
});
export const createPexels = (key: string, send: Send = fetch): Photos => ({
  name: 'Pexels',
  async search(query) {
    const { photos } = await ask(send, 'https://api.pexels.com/v1/search', { query, orientation: 'landscape', per_page: PER_SEARCH }, { authorization: key }, PexelsPhotos);
    return photos.map((p) => ({ id: `pexels-${p.id}`, site: 'Pexels', page: p.url, tags: p.alt || query, previewUrl: p.src.medium, largeUrl: p.src.large2x, width: p.width, height: p.height, user: p.photographer }));
  },
});

const CommonsPages = z.object({
  query: z.object({
    pages: z.array(z.object({
      pageid: z.number(), title: z.string(), index: z.number().optional(),
      imageinfo: z.array(z.object({ mime: z.string(), width: z.number(), height: z.number(), thumburl: z.string().optional(), descriptionurl: z.string(), extmetadata: z.record(z.string(), z.object({ value: z.unknown() })).optional() })).optional(),
    })),
  }).optional(),
});
const LARGE = 1280;
const SMALL = 500;
const plainText = (html: unknown) => String(html ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/** Needs no key. */
export const createCommons = (send: Send = fetch): Photos => ({
  name: 'Wikimedia Commons',
  async search(q) {
    const { query } = await ask(send, 'https://commons.wikimedia.org/w/api.php', {
      action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrnamespace: '6', gsrlimit: PER_SEARCH, gsrsearch: `${q} filetype:bitmap filemime:image/jpeg filew:>1280`,
      prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: String(LARGE), iiextmetadatafilter: 'Artist',
    }, { 'user-agent': AGENT }, CommonsPages);
    return (query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).flatMap(({ pageid, title, imageinfo }): Photo[] => {
      const info = imageinfo?.[0];
      if (!info?.thumburl) return [];
      return [{
        id: `commons-${pageid}`, site: 'Wikimedia Commons', page: info.descriptionurl, tags: title.replace(/^File:|\.\w+$/g, '').replace(/_/g, ' '),
        previewUrl: info.thumburl.replace(`/${LARGE}px-`, `/${SMALL}px-`), largeUrl: info.thumburl, width: info.width, height: info.height, user: plainText(info.extmetadata?.Artist?.value).slice(0, 60) || 'Unknown',
      }];
    });
  },
});

const OpenverseImages = z.object({
  results: z.array(z.object({ id: z.string(), title: z.string().nullish(), creator: z.string().nullish(), url: z.string(), thumbnail: z.string().nullish(), foreign_landing_url: z.string().nullish(), width: z.number().nullish(), height: z.number().nullish(), tags: z.array(z.object({ name: z.string() })).nullish() })),
});
/** Needs no key, but allows only a few searches a day without one, so a card gets one. */
export const createOpenverse = (send: Send = fetch): Photos => ({
  name: 'Openverse',
  atMost: 1,
  async search(q) {
    const { results } = await ask(send, 'https://api.openverse.org/v1/images/', { q, category: 'photograph', aspect_ratio: 'wide', page_size: PER_SEARCH }, { 'user-agent': AGENT }, OpenverseImages);
    return results.flatMap((r): Photo[] => (r.thumbnail && r.width && r.height
      ? [{ id: `openverse-${r.id}`, site: 'Openverse', page: r.foreign_landing_url ?? r.url, tags: [r.title, ...(r.tags ?? []).slice(0, 6).map((t) => t.name)].filter(Boolean).join(', '), previewUrl: r.thumbnail, largeUrl: r.url, width: r.width, height: r.height, user: r.creator || 'Unknown' }]
      : []));
  },
});
