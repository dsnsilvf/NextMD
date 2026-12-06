/** Stricter, offline re-grading of a stored harness run (no model calls). Adds to the mechanical pass/fail:
 *   - warnings (non-info diagnostics) are counted: a document with warnings is only a "clean pass" if there are none;
 *   - visual distance to the HTML+CSS reference at 1440×900 (pixelmatch, threshold 0.15, % of differing pixels over the common area; layout shifts inflate it).
 *  Usage: npx tsx benchmarks/ai-harness/regrade.ts <results/run-….json> */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createHost } from '@nextmd/host';
import { shootNextMD } from '../expressiveness/scripts/shoot';

const req = createRequire(join(import.meta.dirname, '../expressiveness/scripts/fidelity.mjs')); const { PNG } = req('pngjs'); const pm = req('pixelmatch'); const pixelmatch = pm.default ?? pm;
const SH = join(import.meta.dirname, '../expressiveness/screenshots'), OUT = join(import.meta.dirname, 'results/regrade'); mkdirSync(OUT, { recursive: true });
const read = (p: string) => PNG.sync.read(readFileSync(p));
const diff = (a: any, b: any) => { const w = Math.min(a.width, b.width), h = Math.min(a.height, b.height); const c = (i: any) => { const o = new PNG({ width: w, height: h }); PNG.bitblt(i, o, 0, 0, w, h, 0, 0); return o; }; return +(100 * pixelmatch(c(a).data, c(b).data, null, w, h, { threshold: 0.15 }) / (w * h)).toFixed(2); };

const file = process.argv[2]; if (!file) throw new Error('pass a run file');
const run = JSON.parse(readFileSync(file, 'utf8')) as { provider: string; cells: { tech?: string; scenario: string; sample: number; pass: boolean; outputs: string[] }[] };
const rows: Record<string, unknown>[] = [];
import { collectDiagnostics } from './diagnostics';
import { existsSync } from 'node:fs';
for (const c of run.cells.filter((x) => (x.tech ?? 'nextmd') === 'nextmd')) {
  const doc = c.outputs.at(-1)!; const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: doc } as never); inst.runtime.setSurface({ width: 1440 });
  const ds = collectDiagnostics(inst).filter((d) => d.severity !== 'info');
  const tag = `ai-${c.scenario}-${c.sample}`; await shootNextMD(c.scenario, OUT, doc, tag);
  const refP = join(SH, c.scenario, 'html-css-desktop.png'), mine = read(join(OUT, `${tag}-desktop.png`)), ref = existsSync(refP) ? read(refP) : null, nm = read(join(SH, c.scenario, 'nextmd-desktop.png'));
  rows.push({ scenario: c.scenario, sample: c.sample, mechanicalPass: c.pass, warnings: ds.length, warningCodes: [...new Set(ds.map((d) => d.code))], cleanPass: c.pass && ds.length === 0, diffVsHtmlRef: ref ? diff(mine, ref) : null, referenceNextmdDiffVsHtmlRef: ref ? diff(nm, ref) : null, diffVsNextmdReference: diff(mine, nm) });
  console.log(rows.at(-1));
}
writeFileSync(join(OUT, 'regrade.json'), JSON.stringify({ source: file, provider: run.provider, rows }, null, 1));
process.exit(0);
