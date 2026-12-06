import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createDefaultRegistry } from '@nextmd/components';
import { exampleOf } from '@nextmd/components/examples';
import { compile } from '@nextmd/runtime';
import { renderAiReference, exampleList, coverage } from '../scripts/gen-ai-reference';

const reg = createDefaultRegistry();
describe('generated AI reference (Phase 2.7.5 E)', () => {
  it('the committed file is exactly what the generator produces (docs cannot drift from the registry)', () => {
    expect(readFileSync(new URL('../docs/phase-2.7.5/generated/ai-reference.txt', import.meta.url), 'utf8')).toBe(renderAiReference());
    expect(JSON.parse(readFileSync(new URL('../docs/phase-2.7.5/generated/coverage.json', import.meta.url), 'utf8')).components).toBe(coverage().components);
  });
  it('every embedded example compiles without errors or warnings', () => {
    for (const e of exampleList()) expect(compile(e.source, reg).diagnostics.filter((d) => d.severity !== 'info'), e.label).toEqual([]);
  });
  it('every registry example (docs) compiles without errors', () => {
    for (const s of reg.all()) { const ex = exampleOf(s); if (ex) expect(compile(ex, reg).diagnostics.filter((d) => d.severity === 'error'), s.name).toEqual([]); }
  });
  it('lists every component and every method of the allowlist; coverage metrics are consistent', () => {
    const t = renderAiReference();
    for (const s of reg.all()) expect(t, s.name).toContain(`@${s.name}`);
    for (const m of ['includes', 'startsWith', 'toUpperCase', 'replaceAll', 'join']) expect(t).toContain(m);
    const c = coverage(); expect(c.ownPropertiesWithDoc).toBe(c.ownPropertyDeclarations); expect(c.withExample + c.withoutExample).toBe(c.components);
  });
});
