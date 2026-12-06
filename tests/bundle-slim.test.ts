/** Phase 2.7.6.2.4.1 — the slim Dedicated Worker bundle must behave exactly like the full one (diagnostics, hints, positions, resolved tree), and stay small. */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { buildWorker, buildWorkerFull } from '../scripts/build-guest';

const CFG = { profile: 'untrusted', surface: { type: 'inline', width: 900, height: 600 } };
function runWorker(code: string, sources: string[]) {
  const out: Record<string, unknown>[][] = [];
  for (const source of sources) {
    const posted: Record<string, unknown>[] = [];
    const self: { postMessage(m: Record<string, unknown>): void; onmessage: ((e: { data: unknown }) => void) | null; close(): void } = { postMessage: (m) => posted.push(m), onmessage: null, close: () => undefined };
    new Function('self', `${code}\n`)(self);
    self.onmessage!({ data: { t: 'init', source, config: CFG } });
    out.push(posted);
  }
  return out;
}
const fences = (f: string) => [...readFileSync(f, 'utf8').matchAll(/```[\w.-]*\n([\s\S]*?)```/g)].map((m) => m[1]!);
const { PROBES } = await import('../docs/phase-2.7.6.2.4/repro.mts' as string) as { PROBES: Array<[string, string]> };
const corpus = [
  ...PROBES.map((p) => p[1]),
  ...['docs/ai/guide.txt', 'docs/ai/v2/core.txt', ...readdirSync('docs/ai/v2/modules').map((f) => `docs/ai/v2/modules/${f}`), ...readdirSync('docs/ai/modules').map((f) => `docs/ai/modules/${f}`)].flatMap(fences),
  '@chart.bar(data="x") {\n  A: 1\n}', '@chart.pie(data=5)', '@polygon("1,2 3,4")', '@button("a", variant=zzz)', '@box(w="full", gap=oops) {\n  x\n}', '@input("a", bind=nope, rows=3)', '@theme(a) {\n  primary: "nope"\n  font: "a, b"\n}',
];

describe('slim worker bundle (2.7.6.2.4.1)', async () => {
  const [slim, full] = [await buildWorker(), await buildWorkerFull()];
  it('is at least 8 KiB (gzip) smaller than the previous worker and leaves ≥ 5 KiB of headroom under the 100 KiB budget', () => {
    const g = (s: string) => gzipSync(s).length / 1024; const budget = JSON.parse(readFileSync(join(process.cwd(), 'benchmarks/bundle-budget.json'), 'utf8')).modules.worker as number;
    expect(g(full) - g(slim)).toBeGreaterThan(8); expect(budget - g(slim)).toBeGreaterThanOrEqual(5); expect(budget).toBe(100);
  });
  it('drops registry descriptions and the three host-only modules, but keeps what a diagnostic still reads', () => {
    expect(full).toContain('Bar chart. Body lines'); expect(slim).not.toContain('Bar chart. Body lines');
    expect(full).toContain('Width/height ratio'); expect(slim).not.toContain('Width/height ratio');
    expect(slim).toContain('List of [x, y] pairs');            // the only runtime reader of a property description: the `bad-prop` message of an array property
    expect(slim).not.toContain('Compact, copy-pasteable'); expect(full).toContain('Chart options are not universal');
    expect(slim).toContain('is not part of the worker bundle');
  });
  it(`produces byte-identical messages (diagnostics with code, hint and position; resolved tree) on a ${corpus.length}-document corpus`, () => {
    const a = runWorker(full, corpus), b = runWorker(slim, corpus);
    let withDiag = 0;
    for (let i = 0; i < corpus.length; i++) {
      const j = (m: unknown[]) => JSON.stringify(m);
      expect(j(b[i]!), `document #${i}: ${corpus[i]!.slice(0, 60)}`).toBe(j(a[i]!));
      if ((a[i]!.find((m) => m.t === 'diagnostics') as { items: unknown[] } | undefined)?.items.length) withDiag++;
    }
    expect(withDiag).toBeGreaterThan(20);   // the corpus really exercises diagnostics, hints and positions
  });
});
