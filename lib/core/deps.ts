import type { z } from 'zod';
import type { Job } from '../contract';

export type Content = { type: 'text'; text: string } | { type: 'image'; mediaType: string; base64: string };

export interface AiCall {
  job: Job;
  system: string;
  content: Content[];
  toolName: string;
  schema: z.ZodType;
  maxTokens: number;
  /** Someone is looking at the page and waiting: goes ahead of cards made in the background. */
  urgent?: boolean;
  signal?: AbortSignal | undefined;
  /** Called with all of the answer so far, by the services that tell it while they write. */
  onText?: ((text: string) => void) | undefined;
}
export interface AiResult {
  data: unknown;
  model: string;
  /** Everything that was read, also what came from the provider's cache. Null when the provider does not say. */
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd?: number;
}
export type Ai = (call: AiCall) => Promise<AiResult>;
/** One adapter per AI service. `model` comes from Settings. */
export type Provider = (call: AiCall, model: string) => Promise<AiResult>;

export interface Photo {
  id: string;
  /** The site it is from, as it is credited. */
  site: string;
  page: string;
  tags: string;
  previewUrl: string;
  largeUrl: string;
  width: number;
  height: number;
  user: string;
}
/** One site to search. */
export interface Photos {
  name: string;
  /** How many searches it gets for one card; without it, all of them. */
  atMost?: number;
  search(q: string): Promise<Photo[]>;
}

export interface Deps {
  ai: Ai;
  /** Whether the AI that does this job can look at photos. Otherwise it gets their descriptions. */
  sees(job: Job): boolean;
  /** The best ones, searched for every card. */
  photos: Photos[];
  /** Searched when nothing in the others fits. */
  morePhotos: Photos[];
  preview(photo: Photo): Promise<{ mediaType: string; base64: string }>;
  /** Keeps a copy on this computer and returns its address on the site. */
  savePhoto(url: string): Promise<string>;
  saveDrawing(svg: string): string;
  getPhotoSearch(q: string, since: number): Photo[] | null;
  putPhotoSearch(q: string, photos: Photo[], at: number): void;
  now(): number;
}
