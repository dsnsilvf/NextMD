import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { extractDoc, runCell } from '../benchmarks/ai-harness/run';
import { fake } from '../benchmarks/ai-harness/providers';
const ref = readFileSync('benchmarks/expressiveness/implementations/nextmd/B01/main.mdx2', 'utf8');
const sc = { id: 'B01', title: 't', brief: 'b', requiredText: JSON.parse(readFileSync('benchmarks/expressiveness/scenarios/B01/manifest.json', 'utf8')).requiredText as string[] };
describe('AI harness runner (fake provider, no model calls)', () => {
  it('extracts the fenced document', () => { expect(extractDoc('hi\n```mdx2\n@card\n```\nbye')).toBe('@card\n'); });
  it('passes on the first try, and grades only mechanically', async () => {
    const c = await runCell(fake(() => '```mdx2\n' + ref + '```'), sc, 0, 1, "REF"); expect(c.pass && c.firstTryPass && c.rounds === 1).toBe(true);
  });
  it('repairs: garbage first, then the reference after seeing diagnostics', async () => {
    let n = 0; const c = await runCell(fake((p) => (n++ === 0 ? '```mdx2\n@card(widht=1\n```' : (expect(p).toContain('Problems found'), '```mdx2\n' + ref + '```'))), sc, 0, 1, "REF");
    expect(c.pass).toBe(true); expect(c.firstTryPass).toBe(false); expect(c.rounds).toBe(2);
  });
  it('fails honestly when never fixed', async () => { expect((await runCell(fake(() => '@card(widht=1\n'), sc, 0, 1, "REF")).pass).toBe(false); });
});
describe('strictness', () => {
  it('a document that passes mechanically but has warnings is NOT a clean pass and triggers a repair', async () => {
    const warn = '@card(widht=1) {\n  x\n}\n'; let n = 0;
    const c = await runCell(fake(() => '```mdx2\n' + (n++ === 0 ? warn + ref : ref) + '```'), sc, 0, 1, 'REF');
    expect(c.rounds).toBe(2); expect(c.firstTryPass).toBe(false); expect(c.cleanPass).toBe(true);
  });
  it('html checker needs the required texts in the visible text', async () => {
    const { checkHtml } = await import('../benchmarks/ai-harness/run');
    expect((await checkHtml('<body><p>Hello world, this is a long enough text</p></body>', ['Hello'])).ok).toBe(true);
    expect((await checkHtml('<body><p>Hello world, this is a long enough text</p></body>', ['Nope'])).ok).toBe(false);
  });
});
