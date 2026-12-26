// Grok Build, which was the Cursor command line until November 2026. It gets no tools and does not see photos:
// they would only fit in an argument, and Windows cuts those at 32,000 characters.
import type { Provider } from '../core/deps';
import type { Model } from '../providers';
import { jsonSchema, parseJson } from './api';
import { createRunner, jsonIn, withFiles, type ProgramOptions, type ProgramSpec } from './program';

export const GROK: ProgramSpec = {
  name: 'Grok Build', command: 'grok', pathVar: 'GROK_PATH', site: 'https://x.ai/cli', npm: ['@xai-official', 'grok'],
  windows: (home) => [`${home}\\.grok\\bin`, `${home}\\.local\\bin`],
};

// An empty list of tools means "the usual ones", so they are taken away by name. Reading files is the one it insists on.
const TOOLS = ['run_terminal_command', 'search_replace', 'write', 'list_dir', 'grep', 'kill_command_or_subagent', 'todo_write', 'get_command_or_subagent_output', 'scheduler_create', 'scheduler_delete', 'scheduler_list',
  'monitor', 'search_tool', 'use_tool', 'workflow', 'enter_plan_mode', 'exit_plan_mode', 'ask_user_question', 'send_feedback', 'image_gen', 'image_edit', 'image_to_video', 'reference_to_video', 'web_search', 'web_fetch', 'Agent'];

export interface Reply { text?: unknown; structured_output?: unknown; structuredOutput?: unknown; type?: unknown; message?: unknown; usage?: { input_tokens?: unknown; output_tokens?: unknown; cache_read_input_tokens?: unknown }; total_cost_usd?: unknown }
export const number = (value: unknown) => (typeof value === 'number' ? value : null);

export function createGrok(options: ProgramOptions) {
  const { run, failure } = createRunner(GROK, options);
  const ask: Provider = async (call, model) => {
    const schema = JSON.stringify(jsonSchema(call.schema));
    const files = {
      'system.md': `${call.system}\nAnswer directly, without using any tool, only with JSON that follows this schema: ${schema}`,
      'prompt.txt': call.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('\n'),
    };
    const { code, stdout, stderr } = await withFiles(files, (path) => run([
      '--prompt-file', path('prompt.txt'), '--system-prompt-file', path('system.md'), '--output-format', 'json', '--json-schema', schema, '-m', model,
      '--effort', call.job === 'write' ? 'medium' : 'low', '--disallowed-tools', TOOLS.join(','), '--no-subagents', '--no-memory', '--no-plan', '--disable-web-search', '--permission-mode', 'dontAsk', '--no-auto-update',
    ], '', call));
    const reply = jsonIn(stdout) as Reply | null;
    if (!reply || reply.type === 'error') throw failure(typeof reply?.message === 'string' ? reply.message : stderr.trim().split('\n').at(-1) || (code === 0 ? 'no result' : `stopped with exit code ${code}`));
    const { usage } = reply;
    return {
      data: reply.structured_output ?? reply.structuredOutput ?? (typeof reply.text === 'string' ? parseJson(reply.text) : null),
      model, inputTokens: usage ? (number(usage.input_tokens) ?? 0) + (number(usage.cache_read_input_tokens) ?? 0) : null, outputTokens: number(usage?.output_tokens),
      ...(typeof reply.total_cost_usd === 'number' ? { costUsd: reply.total_cost_usd } : {}),
    };
  };
  const models = async (): Promise<Model[] | null> => {
    const { stdout } = await run(['models'], '', { urgent: true, timeoutMs: 15_000 });
    return namesIn(stdout, /\bgrok-\d[\w.-]*/g);
  };
  return { ask, models };
}

/** Model names out of a list written for people. */
export function namesIn(text: string, pattern: RegExp): Model[] | null {
  const ids = [...new Set(text.match(pattern) ?? [])];
  const nice = (id: string) => id.split('-').map((part) => (/^\d/.test(part) ? part : part.toLowerCase() === 'gpt' ? 'GPT' : part.charAt(0).toUpperCase() + part.slice(1))).join(' ');
  return ids.length ? ids.map((id) => ({ id, name: nice(id) })) : null;
}
