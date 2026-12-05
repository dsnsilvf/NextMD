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
export function claudeCli(model: string): Provider {
  return { id: `claude-cli:${model}`, async complete(prompt) {
    const { spawn } = await import('node:child_process');
    const out = await new Promise<string>((res, rej) => { const p = spawn('claude', ['-p', '--output-format', 'json', '--model', model, ...(process.env.NEXTMD_EFFORT ? ['--effort', process.env.NEXTMD_EFFORT] : []), '--tools', ''], { stdio: ['pipe', 'pipe', 'pipe'] }); let o = ''; p.stdout.on('data', (d) => (o += d)); p.on('error', rej); p.on('close', () => res(o)); p.stdin.end(prompt); });
    const j = JSON.parse(out) as { result: string; is_error: boolean; usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number } };
    if (j.is_error) throw new Error(`claude cli: ${String(j.result).slice(0, 200)}`);
    return { text: j.result, inputTokens: j.usage.input_tokens + (j.usage.cache_read_input_tokens ?? 0) + (j.usage.cache_creation_input_tokens ?? 0), outputTokens: j.usage.output_tokens };
  } };
}
/** Deterministic fake used only to test the runner itself. */
export const fake = (answer: (prompt: string) => string): Provider => ({ id: 'fake', complete: async (p) => ({ text: answer(p), inputTokens: p.length >> 2, outputTokens: 1 }) });
