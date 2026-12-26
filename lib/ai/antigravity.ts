// Google's Antigravity command line. It takes text only, so photos are chosen from their descriptions.
import type { Provider } from '../core/deps';
import type { Model } from '../providers';
import { jsonSchema, parseJson } from './api';
import { namesIn, number } from './grok';
import { createRunner, jsonIn, withFiles, type ProgramOptions, type ProgramSpec } from './program';

export const ANTIGRAVITY: ProgramSpec = {
  name: 'Antigravity', command: 'agy', pathVar: 'ANTIGRAVITY_PATH', site: 'https://antigravity.google',
  windows: (home, env) => {
    const local = env.LOCALAPPDATA ?? `${home}\\AppData\\Local`;
    return [`${local}\\antigravity\\bin`, `${local}\\agy\\bin`, `${local}\\Programs\\antigravity\\bin`, `${home}\\.antigravity\\bin`, `${home}\\.local\\bin`];
  },
};

interface Envelope { status?: unknown; response?: unknown; structured_output?: unknown; error?: unknown; usage?: { input_tokens?: unknown; output_tokens?: unknown } }

export function createAntigravity(options: ProgramOptions) {
  const { run, failure } = createRunner(ANTIGRAVITY, options);
  const ask: Provider = async (call, model) => {
    const schema = JSON.stringify(jsonSchema(call.schema));
    // It has no place for a system prompt, so the rules come first.
    const prompt = [call.system, `Answer directly, without using any tool, only with JSON that follows this schema: ${schema}`, ...call.content.flatMap((c) => (c.type === 'text' ? [c.text] : []))].join('\n\n');
    const { code, stdout, stderr } = await withFiles({ 'schema.json': schema }, (path) => run([
      '-p', prompt, '--output-format', 'json', '--json-schema', path('schema.json'), '--model', model, '--effort', call.job === 'write' ? 'medium' : 'low', '--sandbox',
    ], '', call));
    const reply = jsonIn(stdout) as Envelope | null;
    const data = reply?.structured_output ?? (typeof reply?.response === 'string' ? parseJson(reply.response) : null);
    if (!reply || reply.error || (reply.status !== undefined && reply.status !== 'SUCCESS')) {
      const error = reply?.error as { message?: unknown } | string | undefined;
      const said = typeof error === 'string' ? error : typeof error?.message === 'string' ? error.message : '';
      throw failure(said || stderr.trim().split('\n').at(-1) || (code === 0 ? 'no result' : `stopped with exit code ${code}`));
    }
    return { data, model, inputTokens: number(reply.usage?.input_tokens), outputTokens: number(reply.usage?.output_tokens) };
  };
  const models = async (): Promise<Model[] | null> => {
    const { stdout } = await run(['models'], '', { urgent: true, timeoutMs: 15_000 });
    return namesIn(stdout, /\b(?:gemini|claude|gpt)-[\w.-]*\d[\w.-]*/g);
  };
  return { ask, models };
}
