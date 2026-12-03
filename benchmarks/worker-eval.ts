/**
 * Web Worker feasibility measurement. Run: `node --import tsx benchmarks/worker-eval.ts`
 * Question: would moving the runtime (compile + resolve) off the main thread unblock it more than it costs?
 * What a worker design has to pay on the MAIN thread: receiving (structured-clone deserializing) the resolved tree, plus the React/DOM
 * work that is identical either way. What it saves: compile + resolve. Functions (actions, bindings) cannot cross postMessage, so the
 * worker would send action ids and the main thread would post them back — latency is measured as a round trip.
 * Node `worker_threads` uses the same structured-clone algorithm as browser Workers; absolute numbers differ, ratios are indicative.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Worker, MessageChannel } from 'node:worker_threads';
import { deserialize, serialize } from 'node:v8';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';

const root = new URL('..', import.meta.url).pathname;
const registry = createDefaultRegistry();
const src = readFileSync(join(root, 'examples/service-orders.mdx2'), 'utf8');
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, title: `OS ${i}`, customer: `Cliente ${i % 17}`, status: ['aberta', 'andamento', 'concluída'][i % 3], priority: ['alta', 'média', 'baixa'][i % 3], price: 50 + (i % 40) * 10 }));
const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const time = (n: number, f: () => void) => { for (let i = 0; i < 3; i++) f(); const xs: number[] = []; for (let i = 0; i < n; i++) { const t = performance.now(); f(); xs.push(performance.now() - t); } return med(xs); };
/** What a worker could actually post: functions replaced by ids, everything else as data. */
const wire = (v: unknown): unknown => typeof v === 'function' ? '$action' : Array.isArray(v) ? v.map(wire) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, wire(x)])) : v;

console.log('| orders | runtime compute (compile+first resolve) | tree JSON size | serialize (worker side) | deserialize (MAIN thread) | main-thread saving if offloaded | ping round trip (worker idle) |');
console.log('|---|---:|---:|---:|---:|---:|---:|');
const w = new Worker(`const { parentPort } = require('node:worker_threads'); parentPort.on('message', (m) => parentPort.postMessage(m));`, { eval: true });
const rtt = (): Promise<number> => new Promise((res) => { const t = performance.now(); w.once('message', () => res(performance.now() - t)); w.postMessage(1); });
for (const n of [5, 100, 500, 2000]) {
  const data = rows(n);
  const compute = time(n > 500 ? 5 : 15, () => { const c = compile(src, registry); const rt = createRuntime(c.document, registry); rt.store.set('orders', data); rt.render(); });
  const c = compile(src, registry); const rt = createRuntime(c.document, registry); rt.store.set('orders', data);
  const tree = wire(rt.render().nodes);
  const json = JSON.stringify(tree).length;
  const ser = time(15, () => { serialize(tree); });
  const buf = serialize(tree);
  const de = time(15, () => { deserialize(buf); });
  const pings: number[] = []; for (let i = 0; i < 30; i++) pings.push(await rtt());
  console.log(`| ${n} | ${compute.toFixed(1)} ms | ${(json / 1024).toFixed(0)} KiB | ${ser.toFixed(2)} ms | ${de.toFixed(2)} ms | ${(compute - de).toFixed(1)} ms (${(((compute - de) / compute) * 100).toFixed(0)} %) | ${med(pings).toFixed(2)} ms |`);
}
await w.terminate(); void MessageChannel;
