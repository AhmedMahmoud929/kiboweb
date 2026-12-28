// OpenAI's Codex, with everything that acts on the computer turned off: it only reads the call and answers.
import { z } from 'zod';
import type { AiCall, Provider } from '../core/deps';
import { isAppError, type Reason } from '../core/errors';
import type { Model } from '../providers';
import { jsonSchema, parseJson, strictSchema } from './api';
import { createCodexLive } from './codex-live';
import { createRunner, jsonIn, jsonLines, withFiles, type ProgramOptions, type ProgramSpec } from './program';

export const CODEX: ProgramSpec = {
  name: 'Codex', command: 'codex', pathVar: 'CODEX_PATH', site: 'https://developers.openai.com/codex', npm: ['@openai', 'codex'],
  windows: (home, env) => {
    const own = `${env.LOCALAPPDATA ?? `${home}\\AppData\\Local`}\\OpenAI\\Codex\\bin`;
    // The desktop app keeps each version in a folder of its own.
    return [own, `${own}\\*`, `${home}\\.local\\bin`];
  },
};

const NOT_NEEDED = ['shell_tool', 'unified_exec', 'shell_snapshot', 'apps', 'plugins', 'hooks', 'browser_use', 'in_app_browser', 'computer_use', 'image_generation', 'goals', 'multi_agent', 'view_image', 'tool_suggest', 'skill_search', 'memories'];

const Message = z.object({ type: z.literal('item.completed'), item: z.object({ type: z.literal('agent_message'), text: z.string() }) });
const Usage = z.object({ usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }) });

function errorOf(line: Record<string, unknown>): string | undefined {
  const found = line.type === 'turn.failed' ? (line.error as { message?: unknown } | undefined)?.message : line.type === 'error' ? line.message : undefined;
  return typeof found === 'string' ? found : undefined;
}

export function createCodex(options: ProgramOptions) {
  const runner = createRunner(CODEX, options);
  const { run, failure } = runner;
  // A version refuses to start when asked to turn off something it does not know.
  let known: Promise<string[]> | undefined;
  const switches = () => (known ??= run(['features', 'list'], '', { urgent: true, timeoutMs: 15_000 }).then(
    ({ stdout }) => { const names = new Set(stdout.split('\n').map((l) => l.trim().split(/\s/)[0])); return NOT_NEEDED.filter((n) => names.has(n)); },
    (error: unknown) => { known = undefined; throw error; },
  ));

  const live = createCodexLive(runner, switches);
  const rulesOf = (call: AiCall) => `${call.system}\nAnswer directly, without using any tool. Follow every limit in this JSON schema: ${JSON.stringify(jsonSchema(call.schema))}`;
  const effortOf = (call: AiCall) => (call.job === 'write' ? 'medium' : 'low');
  /** Someone is waiting, and there is no photo to send along. */
  const isLive = (call: AiCall) => Boolean(call.urgent) && call.content.every((c) => c.type === 'text');
  /** Asking in another way would end the same. */
  const FINAL = new Set<Reason | undefined>(['signed_out', 'limit', 'offline', 'timeout', 'not_installed']);

  const ask: Provider = async (call, model) => {
    if (isLive(call)) {
      try {
        const text = call.content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');
        const { text: answer, ...used } = await live.ask({ model, system: rulesOf(call), text, schema: strictSchema(jsonSchema(call.schema)), effort: effortOf(call), signal: AbortSignal.any([...(call.signal ? [call.signal] : []), AbortSignal.timeout(options.timeoutMs ?? 240_000)]), onText: call.onText });
        return { data: parseJson(answer), model, ...used };
      } catch (error) {
        if (call.signal?.aborted || (isAppError(error) && FINAL.has(error.reason))) throw error;
        // An older Codex, or one that broke off: started for this one call it may still work.
      }
    }
    const off = await switches();
    const schema = jsonSchema(call.schema);
    const images = call.content.flatMap((c) => (c.type === 'image' ? [c] : []));
    let n = 0;
    const text = call.content.map((c) => (c.type === 'text' ? c.text : `(attached image ${++n})`)).join('\n');
    const nameOf = (i: number) => `image-${i + 1}.${images[i]?.mediaType.split('/')[1] ?? 'jpg'}`;
    const files = {
      'system.md': rulesOf(call),
      'schema.json': JSON.stringify(strictSchema(schema)),
      ...Object.fromEntries(images.map((image, i) => [nameOf(i), Buffer.from(image.base64, 'base64')])),
    };
    const { code, stdout, stderr } = await withFiles(files, (path) => run([
      'exec', '--json', '--ephemeral', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check', '-s', 'read-only',
      '--output-schema', path('schema.json'), '-m', model, '-c', `model_reasoning_effort="${effortOf(call)}"`,
      '-c', 'web_search="disabled"', '-c', 'skills.include_instructions=false', '-c', 'project_doc_max_bytes=0', '-c', `model_instructions_file=${JSON.stringify(path('system.md'))}`,
      ...off.flatMap((name) => ['--disable', name]), ...images.flatMap((_, i) => ['-i', path(nameOf(i))]), '--', '-',
    ], text, call));
    const lines = jsonLines(stdout);
    const answer = lines.map((l) => Message.safeParse(l)).findLast((m) => m.success)?.data?.item.text;
    const error = lines.map(errorOf).findLast((e) => e);
    if (answer === undefined) throw failure(error || stderr.trim().split('\n').at(-1) || (code === 0 ? 'no result' : `stopped with exit code ${code}`));
    const usage = lines.map((l) => Usage.safeParse(l)).findLast((u) => u.success)?.data?.usage;
    return { data: parseJson(answer), model, inputTokens: usage?.input_tokens ?? null, outputTokens: usage?.output_tokens ?? null };
  };

  const List = z.object({ models: z.array(z.object({ slug: z.string(), display_name: z.string(), visibility: z.string().optional() })) });
  const models = async (): Promise<Model[] | null> => {
    const list = List.safeParse(jsonIn((await run(['debug', 'models'], '', { urgent: true, timeoutMs: 15_000 })).stdout));
    return list.success ? list.data.models.filter((m) => (m.visibility ?? 'list') === 'list').map((m) => ({ id: m.slug, name: m.display_name })) : null;
  };
  /** Gets ready for calls like this one, so that the first answer comes as fast as the next. */
  const prepare = (call: AiCall, model: string) => live.prepare(model, rulesOf(call));
  return { ask, models, prepare };
}
