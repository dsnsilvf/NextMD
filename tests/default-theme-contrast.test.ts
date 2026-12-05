import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHost } from '@nextmd/host';
// 2.7.2: the default theme must pass the host's own colour-pair audit (WCAG AA text contrast) in BOTH schemes for every reference interface.
const DIR = join(import.meta.dirname, '../benchmarks/visual/interfaces/default');
for (const mode of ['light', 'dark'] as const) describe(`default theme contrast (${mode})`, () => {
  for (const f of readdirSync(DIR).filter((x) => x.endsWith('.mdx2'))) it(f, () => {
    const src = `@theme {\n  mode: ${mode}\n}\n` + readFileSync(join(DIR, f), 'utf8');
    const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never);
    const r = inst.accessibilityReport();
    expect(r.checked, "no colour pairs were checked").toBeGreaterThan(0);
    expect(r.issues.filter((i: { severity?: string }) => i.severity !== 'info'), JSON.stringify(r.issues).slice(0, 400)).toEqual([]);
  });
});
