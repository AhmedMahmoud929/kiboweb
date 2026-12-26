import { z } from 'zod';
import type { Provider } from '../core/deps';
import { jsonSchema } from './api';
import { createRunner, findProgram, jsonLines, type Lookup, type ProgramOptions, type ProgramSpec } from './program';

export const CLAUDE_CODE: ProgramSpec = {
  name: 'Claude Code', command: 'claude', pathVar: 'CLAUDE_PATH', site: 'https://claude.com/claude-code', npm: ['@anthropic-ai', 'claude-code'],
  windows: (home) => [`${home}\\.local\\bin`],
};
export const findClaude = (lookup: Lookup) => findProgram(CLAUDE_CODE, lookup);

const Result = z.object({
  type: z.literal('result'),
  subtype: z.string().optional(),
  is_error: z.boolean(),
  result: z.string().optional(),
  structured_output: z.unknown().optional(),
  total_cost_usd: z.number().optional(),
  usage: z.object({
    input_tokens: z.number(),
    output_tokens: z.number(),
    cache_read_input_tokens: z.number().nullish(),
    cache_creation_input_tokens: z.number().nullish(),
  }).optional(),
});

export function createClaudeCode(options: ProgramOptions): Provider {
  const { run, failure } = createRunner(CLAUDE_CODE, options);
  return async (call, model) => {
    const args = [
      '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
      '--model', model, '--effort', call.job === 'write' ? 'medium' : 'low', '--system-prompt', call.system,
      '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence',
      '--json-schema', JSON.stringify(jsonSchema(call.schema)),
    ];
    const content = call.content.map((c) => (c.type === 'text' ? c : { type: 'image', source: { type: 'base64', media_type: c.mediaType, data: c.base64 } }));
    const { code, stdout, stderr } = await run(args, `${JSON.stringify({ type: 'user', message: { role: 'user', content } })}\n`, call);
    const reply = jsonLines(stdout).reverse().map((line) => Result.safeParse(line)).find((r) => r.success)?.data;
    if (!reply) throw failure(stderr.trim() || (code === 0 ? 'no result' : `stopped with exit code ${code}`));
    if (reply.is_error) throw failure(reply.result || reply.subtype || 'unknown error');
    const { usage } = reply;
    return {
      data: reply.structured_output ?? null,
      model,
      inputTokens: usage ? usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) : null,
      outputTokens: usage?.output_tokens ?? null,
      ...(reply.total_cost_usd === undefined ? {} : { costUsd: reply.total_cost_usd }),
    };
  };
}
