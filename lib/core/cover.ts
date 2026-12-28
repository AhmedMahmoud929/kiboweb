import type { StoryRow } from '../contract';
import { ask, parseWith, type Parsed } from './ask';
import type { Ai } from './deps';
import { AppError } from './errors';
import { coverSystem, tag } from './prompts';
import { Drawn } from './schemas';

export const COVER = { width: 300, height: 400 } as const;
const FEWEST_SHAPES = 12;
const MOST_ELEMENTS = 500;

const SHAPES = ['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'];
/** Everything a cover is made of. Text, pictures, links, styles, scripts and animations are not in it. */
const ELEMENTS = new Set([...SHAPES, 'g', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'filter', 'feGaussianBlur']);
const LOOKS = new Set([
  'fill', 'fill-opacity', 'fill-rule', 'clip-rule', 'opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit',
  'stop-color', 'stop-opacity', 'clip-path', 'mask', 'filter',
]);
const PLACES = new Set([
  'id', 'd', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'fx', 'fy', 'points', 'offset', 'transform',
  'gradientUnits', 'gradientTransform', 'spreadMethod', 'clipPathUnits', 'maskUnits', 'maskContentUnits', 'filterUnits', 'primitiveUnits', 'in', 'result', 'stdDeviation',
]);
const TAG = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/g;
const POINTS_IN = /^url\(\s*['"]?#([\w-]+)['"]?\s*\)$/;

/** The attributes that may stay. What stands in `style` counts like an attribute of its own. */
function attributesOf(text: string, used: Set<string>): string {
  const kept = new Map<string, string>();
  const keep = (name: string, value: string) => {
    if (value.includes('url')) {
      const id = POINTS_IN.exec(value)?.[1];
      if (!id || !LOOKS.has(name)) return;
      used.add(id);
      kept.set(name, `url(#${id})`);
    } else if (/^[\w\s.,#%()+-]*$/.test(value)) kept.set(name, value.replace(/\s+/g, ' ').trim());
  };
  let style = '';
  for (const [, name = '', quoted = ''] of text.matchAll(/([\w:-]+)\s*=\s*("[^"]*"|'[^']*')/g)) {
    const value = quoted.slice(1, -1);
    if (name === 'style') style = value;
    else if (LOOKS.has(name) || PLACES.has(name)) keep(name, value);
  }
  for (const rule of style.split(';')) {
    const at = rule.indexOf(':');
    const name = rule.slice(0, at).trim();
    if (at > 0 && LOOKS.has(name)) keep(name, rule.slice(at + 1).trim());
  }
  return [...kept].map(([name, value]) => ` ${name}="${value}"`).join('');
}

/** Puts a drawing of an AI together again from the parts that are known to be harmless. Nothing else of it is kept. */
export function readCover(text: string): Parsed<string> {
  const source = text.replace(/<!--[\s\S]*?-->/g, '');
  const open: { name: string; kept: boolean }[] = [];
  const used = new Set<string>();
  const problems: string[] = [];
  let [out, elements, shapes, started, ended] = ['', 0, 0, false, false];
  for (const [, closes, name = '', attributes = '', closed] of source.matchAll(TAG)) {
    if (ended) break;
    if (!started) {
      if (closes || name !== 'svg') continue;
      started = true;
      const box = /\sviewBox\s*=\s*["']([^"']*)["']/.exec(attributes)?.[1]?.trim().split(/[\s,]+/).map(Number);
      if (box?.join(' ') !== `0 0 ${COVER.width} ${COVER.height}`) problems.push(`the svg must have viewBox="0 0 ${COVER.width} ${COVER.height}" and fill it.`);
      continue;
    }
    if (closes) {
      if (name === 'svg' && !open.some((o) => o.name === 'svg')) { ended = true; continue; }
      const at = open.findLastIndex((o) => o.name === name);
      if (at < 0) continue;
      for (const o of open.splice(at).reverse()) if (o.kept) out += `</${o.name}>`;
      continue;
    }
    const kept = ELEMENTS.has(name) && (open.at(-1)?.kept ?? true);
    if (kept) {
      elements++;
      if (SHAPES.includes(name)) shapes++;
      out += `<${name}${attributesOf(attributes, used)}${closed ? '/' : ''}>`;
    }
    if (!closed) open.push({ name, kept });
  }
  if (!started) problems.push('svg must be one <svg> element.');
  else if (!ended) problems.push('the svg is cut off; draw it with fewer and simpler shapes and close every element.');
  for (const o of open.reverse()) if (o.kept) out += `</${o.name}>`;
  if (started && shapes < FEWEST_SHAPES) problems.push(`the drawing has only ${shapes} shapes; draw a whole scene.`);
  if (elements > MOST_ELEMENTS) problems.push(`the drawing has ${elements} elements; use at most ${MOST_ELEMENTS}.`);
  const missing = [...used].filter((id) => !out.includes(` id="${id}"`));
  if (missing.length) problems.push(`these ids are used but not defined: ${missing.join(', ')}.`);
  if (problems.length) return { ok: false, problems };
  return { ok: true, value: `<svg xmlns="http://www.w3.org/2000/svg" width="${COVER.width}" height="${COVER.height}" viewBox="0 0 ${COVER.width} ${COVER.height}">${out}</svg>` };
}

/** What the artist may know: the opening. Nobody can give away an ending they have not read. */
export function openingOf({ total, chapters }: Pick<StoryRow, 'total' | 'chapters'>): string {
  const paragraphs = chapters[0]?.data.paragraphs ?? [];
  return paragraphs.slice(0, total === 1 ? Math.ceil(paragraphs.length * 0.6) : paragraphs.length).join('\n').replaceAll('*', '');
}

/** Draws the cover of a story, as an SVG that is safe to show. */
export async function drawCover(ai: Ai, story: Pick<StoryRow, 'title' | 'genre' | 'total' | 'chapters'>): Promise<string> {
  const text = [tag('title', story.title), tag('teaser', story.chapters[0]?.data.teaser ?? ''), tag('opening', openingOf(story)), 'Draw its cover.'].join('\n');
  const parse = (data: unknown): Parsed<string> => {
    const parsed = parseWith(Drawn, data);
    return parsed.ok ? readCover(parsed.value.svg) : parsed;
  };
  const { result } = await ask(ai, { job: 'write', system: coverSystem(story.genre), content: [{ type: 'text', text }], toolName: 'draw_cover', schema: Drawn, maxTokens: 9000 }, parse);
  if (!result.ok) throw new AppError('unavailable', `the cover stayed invalid: ${result.problems.join(' ')}`, 'bad_reply');
  return result.value;
}
