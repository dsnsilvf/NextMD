/** Phase 2.7.6.8 — the Antigravity CLI provider builds its call deterministically (no model is called). */
import { describe, it, expect } from 'vitest';
import { agyCliArgs } from '../benchmarks/ai-harness/providers';

describe('agy provider (offline)', () => {
  it('passes the model, JSON output and the prompt as the -p argument, and nothing else', () => {
    expect(agyCliArgs('gemini-4-neon-medium', 'hello')).toEqual(['--model', 'gemini-4-neon-medium', '--output-format', 'json', '-p', 'hello']);
  });
  it('keeps a multi-line prompt as ONE argument (no shell is involved)', () => {
    const p = 'line 1\n"quoted" $VAR `cmd`\nline 3'; const a = agyCliArgs('m', p); expect(a[a.length - 1]).toBe(p); expect(a).toHaveLength(6);
  });
});
