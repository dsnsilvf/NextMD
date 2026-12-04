/**
 * Phase 2.5 vs 2.6 micro-benchmarks (no DOM). Run: `node --expose-gc --import tsx benchmarks/phase26.ts <label> [runs]`.
 * Shared cells use only APIs present in both phases so the SAME file can run in a phase-2.5 worktree. Cells marked (2.6) are skipped when the API is absent.
 * Method: 5 warm-up calls, then N timed calls per cell; each cell is repeated `runs` times in separate batches; output = median of medians, p95, min, max (ms).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { buildScene, sceneToSvg, type ShapeInput } from '@nextmd/canvas';
import { createHost } from '@nextmd/host';

const label = process.argv[2] ?? 'run', RUNS = Number(process.argv[3] ?? 5), N = 30;
const registry = createDefaultRegistry();
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]!; };
const med = (a: number[]) => pct(a, 0.5);
function time(fn: () => void): number { const t = performance.now(); fn(); return performance.now() - t; }
function cell(name: string, setup: () => () => void) {
  const medians: number[] = [], p95s: number[] = [];
  for (let r = 0; r < RUNS; r++) { const fn = setup(); for (let i = 0; i < 5; i++) fn(); const xs: number[] = []; for (let i = 0; i < N; i++) xs.push(time(fn)); medians.push(med(xs)); p95s.push(pct(xs, 0.95)); }
  return { name, median: med(medians), p95: med(p95s), min: Math.min(...medians), max: Math.max(...medians) };
}
const cards = (n: number) => '@theme {\n  primary: "#4f46e5"\n}\n@style(k) {\n  bg: "#eef2ff"\n  rounded: 8\n  pad: 8\n  @hover {\n    bg: "#e0e7ff"\n  }\n}\n@variant(button.v) {\n  bg: "#111827"\n  fg: "#fff"\n}\n' + Array.from({ length: n }, (_, i) => `@card(style=k, id=c${i})\n  Item ${i}\n  @button("Ok ${i}", variant="v")`).join('\n');
const out: ReturnType<typeof cell>[] = [];

out.push(cell('style: compile 200 styled cards', () => () => { compile(cards(200), registry); }));
out.push(cell('style: first resolve 200 styled cards', () => { const c = compile(cards(200), registry); return () => { createRuntime(c.document, registry).render(); }; }));
out.push(cell('style: update (state change) 200 styled cards', () => { const c = compile('@state n = 0\n' + cards(200) + '\n@text("{{ n }}")', registry); const rt = createRuntime(c.document, registry); rt.render(); return () => { rt.render(); }; }));
out.push(cell('theme: switch @useTheme on 200 cards', () => {
  const src = '@state mode = "a"\n@theme(a) {\n  primary: "#111111"\n  @style(card) {\n    bg: "#eeeeee"\n  }\n}\n@theme(b) {\n  primary: "#222222"\n  @style(card) {\n    bg: "#dddddd"\n  }\n}\n@useTheme(mode)\n' + Array.from({ length: 200 }, (_, i) => `@card\n  Item ${i}`).join('\n') + '\n@button("t", id=sw, click=mode = mode == "a" ? "b" : "a")';
  const c = compile(src, registry); const rt = createRuntime(c.document, registry); let r = rt.render();
  const find = (ns: any[]): any => { for (const n of ns) { if (n.id === 'sw') return n; const f = find(n.children ?? []); if (f) return f; } };
  return () => { find(r.nodes).props.click(); r = rt.render(); };
}));
const shapes = (n: number) => '@canvas(800, 600) {\n' + Array.from({ length: n }, (_, i) => `  @circle(${(i * 7) % 780 + 10}, ${(i * 11) % 580 + 10}, 6, fill=teal, stroke=black)`).join('\n') + '\n}';
out.push(cell('geometry: buildScene + svg, 500 circles', () => { const c = compile(shapes(500), registry); const rt = createRuntime(c.document, registry); const cv = rt.render().nodes.find((n: any) => n.name === 'canvas') as any; return () => { sceneToSvg(buildScene(cv as ShapeInput)); }; }));
out.push(cell('lifecycle: host.create + render + destroy (40 instances)', () => { const h = createHost({ legacyUnrestricted: true } as never); return () => { for (let i = 0; i < 40; i++) { const x = h.create({ source: cards(5) }); x.runtime.render(); x.destroy(); } }; }));

const out26: ReturnType<typeof cell>[] = [];
try {
  const iso = await import('@nextmd/isolated');
  const good = { v: 1, inst: 'i', seq: 1, t: 'emit', requestId: '1', name: 'a.b', payload: { a: [1, 2, 3], b: 'x' } };
  out26.push(cell('(2.6) protocol validate, 10k messages', () => () => { for (let i = 0; i < 10000; i++) iso.validate({ ...good, seq: i + 1 }, 'g2h', { inst: 'i', lastSeq: 0 }); }));
  const b = new iso.CapabilityBroker(); iso.registerDefaultCapabilities(b, new iso.ResourceBroker(), () => 1); b.grant('events.emit');
  const ctx = { documentId: 'd', instanceId: 'i', lifecycle: () => 'active' as const };
  out26.push(cell('(2.6) capability request, 1k calls (rate limit stops most: measures deny path too)', () => () => { for (let i = 0; i < 1000; i++) void b.request(ctx, 'events.emit', { name: 'a.b', payload: {} }); }));
  out26.push(cell('(2.6) accessibility report, 200 styled cards', () => { const x = createHost({ legacyUnrestricted: true } as never).create({ source: cards(200) }); return () => { x.accessibilityReport(); }; }));
} catch { /* phase 2.5 worktree: no @nextmd/isolated */ }

const md = [`# Phase 2.6 micro-benchmarks — ${label}`, '', `- Node ${process.version}, ${cpus()[0]!.model} ×${cpus().length}, ${(totalmem() / 2 ** 30).toFixed(1)} GiB, ${process.platform}; ${new Date().toISOString()}`, `- ${RUNS} runs × ${N} timed calls per cell (+5 warm-up). Value = median of per-run medians (ms); p95 = median of per-run p95; min/max = range of per-run medians (dispersion). Single process, other load uncontrolled.`, '', '| cell | median | p95 | min | max |', '|---|---|---|---|---|', ...[...out, ...out26].map((c) => `| ${c.name} | ${c.median.toFixed(3)} | ${c.p95.toFixed(3)} | ${c.min.toFixed(3)} | ${c.max.toFixed(3)} |`)].join('\n');
mkdirSync('benchmarks/results', { recursive: true }); writeFileSync(`benchmarks/results/phase26-${label}.md`, md + '\n'); console.log(md);
