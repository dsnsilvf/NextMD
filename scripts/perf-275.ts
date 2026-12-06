/** Phase 2.7.5 — micro-measurements (median of 7 runs of N iterations): compile, method call vs namespace call, structured report, formatter styles. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { formatSource } from '@nextmd/parser';
import { buildReport } from '@nextmd/cli';
const reg = createDefaultRegistry(); const dir = new URL('../experiments/authoring-profiles/fixtures/', import.meta.url);
const docs = readdirSync(dir).filter((f) => f.endsWith('.mdx2')).map((f) => readFileSync(new URL(f, dir), 'utf8'));
const med = (f: () => void, n: number) => { const t: number[] = []; for (let r = 0; r < 7; r++) { const s = performance.now(); for (let i = 0; i < n; i++) f(); t.push((performance.now() - s) / n); } return +t.sort((a, b) => a - b)[3]!.toFixed(4); };
const rt = (src: string) => () => { const c = compile(src, reg); createRuntime(c.document, reg, { mode: 'tolerant' }).render(); };
const m = '@state e = "a@b.c"\n@text(e.includes("@") ? "yes" : "no")\n', n = '@state e = "a@b.c"\n@text(str.includes(e, "@") ? "yes" : "no")\n';
const out = {
  nodeVersion: process.version, note: 'wall-clock ms per iteration, median of 7 repetitions; single machine; relative figures matter, absolute ones do not',
  compileAndRenderFixtures_msPerDoc: med(() => docs.forEach((d) => rt(d)()), 3) / docs.length,
  methodCall_ms: med(rt(m), 200), namespaceCall_ms: med(rt(n), 200),
  buildReport_msPerDoc: med(() => docs.forEach((d) => buildReport(d)), 3) / docs.length,
  formatReadable_msPerDoc: med(() => docs.forEach((d) => formatSource(d, { style: 'readable' })), 5) / docs.length,
  formatCompact_msPerDoc: med(() => docs.forEach((d) => formatSource(d, { style: 'compact' })), 5) / docs.length,
};
writeFileSync(new URL('../docs/phase-2.7.5/data/performance.json', import.meta.url), JSON.stringify(out, null, 1) + '\n'); console.log(out);
