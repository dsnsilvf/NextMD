/**
 * Phase 2.4 security-layer benchmark (no React, no DOM, no network). Run: `node --expose-gc --import tsx benchmarks/security.ts <label>`
 *
 * Measures the cost the permission layer adds on top of what 2.3 already did: authorization checks, safe-event construction, dispatch,
 * the static capability analyzer, blocked (locked) interaction, timers under the shared scheduler, memory per instance and create/destroy
 * cycles with and without a security configuration. Same method as benchmarks/runtime.ts (5 warm-up calls, N timed calls, median / p95 / p99).
 * Compare with the 2.3 numbers produced by benchmarks/runtime.ts on the same machine in the same session (docs/performance.md).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { makeSafeEvent, rawUiEvent } from '@nextmd/core';
import { createHost } from '@nextmd/host';
import { Scheduler, analyze, type Driver } from '@nextmd/runtime';
import { parse } from '@nextmd/parser';
import { createDefaultRegistry } from '@nextmd/components';

const registry = createDefaultRegistry();

const label = process.argv[2] ?? 'run';
const out: string[] = [];
const log = (s = '') => { out.push(s); console.log(s); };
const f = (x: number) => (x < 1 ? x.toFixed(4) : x.toFixed(2));
const table = (head: string[], rows: string[][]) => { log(`| ${head.join(' | ')} |`); log(`|${head.map(() => '---').join('|')}|`); for (const r of rows) log(`| ${r.join(' | ')} |`); log(); };

/** ns per operation, measured over `iters` operations per sample, `samples` samples. */
function perOp(iters: number, fn: () => void, samples = 15): { median: number; p95: number; max: number } {
  for (let i = 0; i < 3; i++) for (let j = 0; j < iters / 10; j++) fn();
  const xs: number[] = [];
  for (let s = 0; s < samples; s++) { const t = performance.now(); for (let j = 0; j < iters; j++) fn(); xs.push(((performance.now() - t) * 1e6) / iters); }
  xs.sort((a, b) => a - b);
  return { median: xs[Math.floor(xs.length / 2)]!, p95: xs[Math.min(xs.length - 1, Math.floor(xs.length * 0.95))]!, max: xs[xs.length - 1]! };
}
const ns = (s: { median: number; p95: number; max: number }) => `${f(s.median)} / ${f(s.p95)} / ${f(s.max)}`;
const gc = () => (globalThis as { gc?: () => void }).gc?.();
const heap = () => { gc(); gc(); return process.memoryUsage().heapUsed; };

log(`# NextMD security-layer benchmark — ${label}`);
log();
log(`- Node ${process.version}, ${cpus()[0]?.model ?? 'cpu'} ×${cpus().length}, ${process.platform}; ${new Date().toISOString()}`);
log(`- Cells are **ns per operation (median / p95 / max over 15 samples)** unless stated. Runtime only. Other load on the machine is not controlled.`);
log();

const SRC = '@state n = 0\n@state r = idle()\n@button("inc", click=n++)\n@button("send", click=emit("chat.send", {}, "r"))\n@card(id="c") {\n  hello {{ n }}\n}';
const host = createHost();
const mk = (security?: object, source = SRC) => host.create({ source, events: ['chat.send'], ...(security ? { security } : {}) } as never);

// ---------------------------------------------------------------- 1. authorization checks
log('## 1. Authorization (`gate.check`, per call)');
log();
{
  const legacy = mk();
  const trusted = mk({ profile: 'trusted', interactionLock: 'unlocked' });
  const untrusted = mk({ profile: 'untrusted', interactionLock: 'unlocked' });
  const scoped = mk({ profile: 'trusted', interactionLock: 'unlocked' });
  for (let i = 0; i < 5; i++) scoped.grant('events.external', { events: [`e${i}`, `f${i}`] });
  const locked = mk({ profile: 'trusted', interactionLock: 'locked' });
  const rows: string[][] = [];
  const gates: [string, typeof legacy, string, object | undefined][] = [
    ['no security option (legacy: allow all)', legacy, 'state.write', undefined],
    ['trusted, state.write (allow)', trusted, 'state.write', undefined],
    ['trusted, events.external, event in allowlist', trusted, 'events.external', { event: 'chat.send' }],
    ['5 scoped grants, matching the last one', scoped, 'events.external', { event: 'f4' }],
    ['untrusted, timer (ask → denied, no gesture)', untrusted, 'timer', undefined],
    ['locked, state.write (denied by lock)', locked, 'state.write', undefined],
  ];
  for (const [name, inst, perm, scope] of gates) {
    const g = inst.runtime.gate;
    rows.push([name, ns(perOp(200_000, () => { g.check(perm as never, scope as never, 'gesture'); }))]);
  }
  table(['case', 'ns / check'], rows);
  for (const i of [legacy, trusted, untrusted, scoped, locked]) i.destroy();
}

// ---------------------------------------------------------------- 2. events / interaction
log('## 2. Events and interaction');
log();
const findBtn = (inst: { runtime: { render(): { nodes: any[] } } }, name: string) => { const f2 = (ns: any[]): any => { for (const n of ns) { if (n.name === 'button' && n.props.text === name) return n; const r = f2(n.children ?? []); if (r) return r; } }; return f2(inst.runtime.render().nodes); };
{
  const raw = rawUiEvent({ type: 'click', x: 10, y: 20, key: 'a', delta: 0.016 });
  table(['case', 'ns / op'], [['makeSafeEvent (click, 4 fields)', ns(perOp(200_000, () => { makeSafeEvent(raw); }))]]);
  // The dispatcher caps a handler at a few runs per second (by design), so sustained loops would measure the *drop* path. Real cost of a
  // processed click: many fresh instances, a few clicks each, total time / clicks.
  const per = 8, docs = 400;
  const run = (security: object | undefined, btnName: string) => {
    const xs: number[] = []; let applied = 0, emitted = 0;
    for (let rep = 0; rep < 5; rep++) {
      const insts = Array.from({ length: docs }, () => mk(security, SRC)); const btns = insts.map((i) => findBtn(i, btnName));
      if (btnName === 'send') for (const i of insts) (i as any).opts.onEvent = () => { emitted++; };
      const t = performance.now(); for (let k = 0; k < docs; k++) for (let j = 0; j < per; j++) btns[k].props.click(); xs.push(((performance.now() - t) * 1e6) / (docs * per));
      applied += insts.reduce((a2, i) => a2 + (i.runtime.snapshot().state.n as number), 0); insts.forEach((i) => i.destroy());
    }
    xs.sort((a2, b2) => a2 - b2);
    return { cell: `${f(xs[2]!)} / ${f(xs[4]!)} / ${f(xs[4]!)}`, applied, emitted };
  };
  const legacy = run(undefined, 'inc'), trusted = run({ profile: 'trusted', interactionLock: 'unlocked' }, 'inc'), lockedR = run({ profile: 'trusted', interactionLock: 'locked' }, 'inc'), em = run({ profile: 'trusted', interactionLock: 'unlocked' }, 'send');
  table(['case (8 clicks on each of 400 fresh instances)', 'ns / click (median / p95 / max of 5)', 'state changes applied / host events'], [
    ['no security option: `n++`', legacy.cell, `${legacy.applied} / –`],
    ['trusted, unlocked: `n++`', trusted.cell, `${trusted.applied} / –`],
    ['trusted, LOCKED: `n++` (denied, violation recorded)', lockedR.cell, `${lockedR.applied} / –`],
    ['trusted, unlocked: `emit("chat.send")`', em.cell, `– / ${em.emitted}`],
  ]);
}

// ---------------------------------------------------------------- 3. analyzer
log('## 3. Static capability analysis (`analyze`)');
log();
{
  const card = `@card("Bloco") {
  @metric("Receita", format.currency(price * qty, "BRL"), trend="+12%")
  @button("go", click=emit("chat.send", {}, "r"))
  ![i](https://img.example.com/a.png)
  @if qty > 3 {
    @badge("ok", color=green)
  }
}
`;
  const rows: string[][] = [];
  for (const n of [10, 100, 500]) {
    const src = `@state qty = 5\n@state price = 9.9\n@state r = idle()\n@grid(3)\n${card.split('\n').map((l) => '  ' + l).join('\n').repeat(n)}`;
    const { document } = parse(src);
    const iters = n >= 500 ? 20 : n >= 100 ? 100 : 400;
    const s = perOp(iters, () => { analyze(document, registry); }, 9);
    rows.push([`${n} cards (${(src.length / 1024).toFixed(0)} KiB)`, `${f(s.median / 1e6)} / ${f(s.p95 / 1e6)} / ${f(s.max / 1e6)}`]);
  }
  table(['document', 'ms (median / p95 / max)'], rows);
}

// ---------------------------------------------------------------- 5. timers
log('## 4. Shared scheduler (virtual time: no real waiting)');
log();
{
  let t = 0; const q: { at: number; cb: () => void }[] = [];
  const driver: Driver = { now: () => t, schedule: (ms, cb) => { const e = { at: t + ms, cb }; q.push(e); return () => { const i = q.indexOf(e); if (i >= 0) q.splice(i, 1); }; } };
  const advance = (ms: number) => { const end = t + ms; for (;;) { let bi = -1; for (let i = 0; i < q.length; i++) if (bi < 0 || q[i]!.at < q[bi]!.at) bi = i; const n = q[bi]; if (!n || n.at > end) break; t = Math.max(t, n.at); q.splice(bi, 1); n.cb(); } t = end; };
  const nm = createHost({ scheduler: new Scheduler({ driver }) });
  const rows: string[][] = [];
  for (const docs of [10, 100, 300]) {
    const insts = Array.from({ length: docs }, () => { const i = nm.create({ source: '@state n = 0\n@timer(fps=30, tick=n++)\n@timer(fps=10, tick=n++)\n@card {\n  x {{ n }}\n}', security: { profile: 'trusted' } } as never); i.render(); return i; });
    const active = insts.reduce((a2, i) => a2 + i.runtime.activeTimers, 0);
    const t0 = performance.now(); advance(10_000); const dt = performance.now() - t0;
    const ticks = insts.reduce((a2, i) => a2 + (i.runtime.snapshot().state.n as number), 0);
    rows.push([String(docs), String(active), String(ticks), `${dt.toFixed(1)} ms`, `${((dt * 1000) / Math.max(1, ticks)).toFixed(2)} µs`]);
    insts.forEach((i) => i.destroy());
  }
  table(['documents', 'timers admitted (cap 100)', 'ticks in 10 s virtual', 'CPU for 10 s virtual', 'per tick'], rows);
}

// ---------------------------------------------------------------- 6. memory + cycles
log('## 5. Memory and lifecycle');
log();
{
  const N = 300;
  const measure = (security: object | undefined) => {
    const h = createHost(); const before = heap();
    const xs = Array.from({ length: N }, () => { const i = h.create({ source: SRC, events: ['chat.send'], ...(security ? { security } : {}) } as never); i.render(); return i; });
    const held = heap() - before; xs.forEach((i) => i.destroy()); const after = heap() - before;
    return { per: held / N, leak: after };
  };
  measure(undefined); measure({ profile: 'trusted' });
  const a = measure(undefined), b = measure({ profile: 'trusted' }), c = measure({ profile: 'untrusted' });
  const cyc = (security: object | undefined) => { const h = createHost(); const t = performance.now(); for (let i = 0; i < 1000; i++) { const x = h.create({ source: SRC, events: ['chat.send'], ...(security ? { security } : {}) } as never); x.render(); x.destroy(); } return (performance.now() - t); };
  cyc(undefined); cyc({ profile: 'trusted' });
  table(['configuration', 'heap / instance (rendered)', 'residual heap after destroying all (one-time caches/JIT; not per instance)', 'create+render+destroy ×1000'], [
    ['no security option', `${(a.per / 1024).toFixed(1)} KiB`, `${(a.leak / 1024).toFixed(0)} KiB`, `${cyc(undefined).toFixed(0)} ms`],
    ['profile trusted', `${(b.per / 1024).toFixed(1)} KiB`, `${(b.leak / 1024).toFixed(0)} KiB`, `${cyc({ profile: 'trusted' }).toFixed(0)} ms`],
    ['profile untrusted (locked)', `${(c.per / 1024).toFixed(1)} KiB`, `${(c.leak / 1024).toFixed(0)} KiB`, `${cyc({ profile: 'untrusted' }).toFixed(0)} ms`],
  ]);
}

mkdirSync(join(new URL('..', import.meta.url).pathname, 'benchmarks/results'), { recursive: true });
writeFileSync(join(new URL('..', import.meta.url).pathname, `benchmarks/results/security-${label}.md`), out.join('\n') + '\n');
