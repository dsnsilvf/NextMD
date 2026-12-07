/** Model providers for the harness. Credentials are read from the environment only and never written anywhere. */
export interface Completion { text: string; inputTokens: number; outputTokens: number }
export interface Provider { id: string; complete(prompt: string): Promise<Completion> }

/** Anthropic Messages API (needs ANTHROPIC_API_KEY). Token counts are the provider's own `usage`. */
export function anthropicApi(model: string, maxTokens = 6000): Provider {
  const key = process.env.ANTHROPIC_API_KEY; if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
  return { id: `anthropic-api:${model}`, async complete(prompt) {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model, max_tokens: maxTokens, temperature: 0, messages: [{ role: 'user', content: prompt }] }) });
    if (!r.ok) throw new Error(`API ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json() as { content: { type: string; text: string }[]; usage: { input_tokens: number; output_tokens: number } };
    return { text: j.content.filter((c) => c.type === 'text').map((c) => c.text).join(''), inputTokens: j.usage.input_tokens, outputTokens: j.usage.output_tokens };
  } };
}

/** OpenAI Chat Completions (needs OPENAI_API_KEY in the environment). Token counts are the provider's own `usage`. */
export function openaiApi(model: string, maxTokens = 6000): Provider {
  const key = process.env.OPENAI_API_KEY; if (!key) throw new Error('OPENAI_API_KEY is not set');
  return { id: `openai:${model}`, async complete(prompt) {
    const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ model, temperature: 0, max_completion_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] }) });
    if (!r.ok) throw new Error(`OpenAI ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json() as { choices: { message: { content: string } }[]; usage: { prompt_tokens: number; completion_tokens: number } };
    return { text: j.choices[0]?.message.content ?? '', inputTokens: j.usage.prompt_tokens, outputTokens: j.usage.completion_tokens };
  } };
}

/** The user's own Claude Code login (`claude -p`, tools disabled): needs a valid `claude auth login` / CLAUDE_CODE_OAUTH_TOKEN. */
/** Arguments of the `claude` CLI call. `isolate` (2.7.6.4.2): the benchmark prompt must be the ONLY context the model gets, so the call is hermetic: no tools, no MCP servers, no skills/slash commands,
 *  no project/local settings, no saved session; the caller also runs it from an empty directory (no project memory, CLAUDE.md or git status). Historical `cli` runs keep the original arguments. */
export const claudeCliArgs = (model: string, isolate = false, effort = process.env.NEXTMD_EFFORT): string[] => ['-p', '--output-format', 'json', '--model', model, ...(effort ? ['--effort', effort] : []), '--tools', '', ...(isolate ? ['--strict-mcp-config', '--disable-slash-commands', '--setting-sources', 'user', '--no-session-persistence'] : [])];
export function claudeCli(model: string, opts: { isolate?: boolean; cwd?: string } = {}): Provider {
  return { id: `claude-cli:${model}${opts.isolate ? ':isolated' : ''}`, async complete(prompt) {
    const { spawn } = await import('node:child_process'); const { mkdtempSync } = await import('node:fs'); const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
    const cwd = opts.isolate ? opts.cwd ?? process.env.NEXTMD_CLI_CWD ?? mkdtempSync(join(tmpdir(), 'nmd-cli-')) : undefined;
    const out = await new Promise<string>((res, rej) => { const p = spawn('claude', claudeCliArgs(model, !!opts.isolate), { stdio: ['pipe', 'pipe', 'pipe'], ...(cwd ? { cwd } : {}) }); let o = ''; p.stdout.on('data', (d) => (o += d)); p.on('error', rej); p.on('close', () => res(o)); p.stdin.end(prompt); });
    const j = JSON.parse(out) as { result: string; is_error: boolean; usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number } };
    if (j.is_error) throw new Error(`claude cli: ${String(j.result).slice(0, 200)}`);
    return { text: j.result, inputTokens: j.usage.input_tokens + (j.usage.cache_read_input_tokens ?? 0) + (j.usage.cache_creation_input_tokens ?? 0), outputTokens: j.usage.output_tokens };
  } };
}
/** Arguments of the Antigravity CLI (`agy`) call (2.7.6.8). The wrapper `agy-clean` already runs it with a clean HOME (no global GEMINI.md, no skills) and slash commands disabled; the model name carries the reasoning level
 *  (`gemini-4-neon-medium`). The prompt is the argument of `-p`; the caller runs it from an empty directory. */
export const agyCliArgs = (model: string, prompt: string): string[] => ['--model', model, '--output-format', 'json', '-p', prompt];
export function agyCli(model: string, opts: { bin?: string; cwd?: string } = {}): Provider {
  return { id: `agy-cli:${model}:isolated`, async complete(prompt) {
    const { spawn } = await import('node:child_process'); const { mkdtempSync } = await import('node:fs'); const { tmpdir, homedir } = await import('node:os'); const { join } = await import('node:path');
    const cwd = opts.cwd ?? process.env.NEXTMD_CLI_CWD ?? mkdtempSync(join(tmpdir(), 'nmd-agy-')); const bin = opts.bin ?? process.env.NEXTMD_AGY ?? join(homedir(), '.local/bin/agy-clean');
    const out = await new Promise<string>((res, rej) => { const p = spawn(bin, agyCliArgs(model, prompt), { stdio: ['ignore', 'pipe', 'pipe'], cwd }); let o = ''; p.stdout.on('data', (d) => (o += d)); p.on('error', rej); p.on('close', () => res(o)); });
    const j = JSON.parse(out.slice(out.indexOf('{'))) as { status: string; response: string; usage: { input_tokens: number; output_tokens: number; cache_read_tokens?: number } };
    if (j.status !== 'SUCCESS') throw new Error(`agy cli: ${j.status} ${String(j.response).slice(0, 200)}`);
    return { text: j.response, inputTokens: j.usage.input_tokens + (j.usage.cache_read_tokens ?? 0), outputTokens: j.usage.output_tokens };
  } };
}
/** Deterministic fake used only to test the runner itself. */
export const fake = (answer: (prompt: string) => string): Provider => ({ id: 'fake', complete: async (p) => ({ text: answer(p), inputTokens: p.length >> 2, outputTokens: 1 }) });
