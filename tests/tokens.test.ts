import { describe, expect, it } from 'vitest';
import { approxTokens, countTokens, TOKENIZERS } from '@nextmd/tokens';
describe('token counter module', () => {
  it('counts with real tokenizers and returns consistent, positive numbers', () => {
    const c = countTokens('@button("Salvar", click=n += 1)');
    expect(c.o200k).toBeGreaterThan(3); expect(c.cl100k).toBeGreaterThan(3); expect(c.claudeLegacy).toBeGreaterThan(3); expect(c.chars).toBe(31);
    expect(countTokens('a'.repeat(400)).o200k).toBeLessThan(400);
  });
  it('labels what each number is: legacy is never presented as a current Claude tokenizer; estimates are tagged', () => {
    expect(TOKENIZERS.claudeLegacy).toMatch(/LEGACY.*NOT valid for current Claude/);
    expect(approxTokens('abcdefgh')).toEqual({ value: 2, kind: 'estimate' });
  });
});
