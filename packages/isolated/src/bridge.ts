/**
 * Worker ⇄ shell bridge. The Worker owns parsing, compilation, expression evaluation, state, style resolution, event handling and
 * limits; the shell owns only rendering. What crosses is DATA: the resolved render tree with every function replaced by a stable id.
 * Calls travel back as `{ id, args }`; the Worker looks the id up in ITS OWN table, so the shell can never run anything but handlers the
 * runtime produced for the current document.
 */
export const BRIDGE_VERSION = 1;
export const FN = '$fn';
export interface FnRef { [FN]: string }
export const isFnRef = (v: unknown): v is FnRef => !!v && typeof v === 'object' && typeof (v as FnRef)[FN] === 'string' && Object.keys(v).length === 1;

export type WorkerIn =
  | { t: 'init'; source: string; config: unknown }
  | { t: 'update'; source: string } | { t: 'patch'; text: string }
  | { t: 'call'; id: string; args: unknown[]; trusted: boolean; origin?: string; cseq: number }
  | { t: 'doc-event'; type: string; extra: Record<string, unknown>; origin?: string }
  | { t: 'gesture'; trusted: boolean }
  | { t: 'respond'; requestId: string; data?: unknown; error?: string }
  | { t: 'lock'; locked: boolean } | { t: 'suspend'; on: boolean } | { t: 'mounted'; on: boolean }
  | { t: 'surface'; width: number; height: number }
  | { t: 'rendered'; version: number }   // shell committed (or rejected) the tree of this version: backpressure ack
  | { t: 'ping'; n: number } | { t: 'destroy' };
export type WorkerOut =
  | { t: 'tree'; version: number; ack: number; tree: unknown; gate: GateSnapshot; docEvents: string[]; suspended: boolean; budget: { animations: number } }
  | { t: 'emit'; requestId: string; name: string; payload: unknown }
  | { t: 'ready'; diagnostics: number } | { t: 'diagnostics'; items: { severity: string; message: string; code?: string; hint?: string; line?: number; col?: number }[] }
  | { t: 'violation'; kind: string; detail: string }
  | { t: 'pong'; n: number } | { t: 'fatal'; message: string };
export interface GateSnapshot { locked: boolean; allowed: Record<string, boolean> }

/** Deep-copies a value into structured-clone-safe data, replacing functions by ids registered in `table`. Cycles are cut; depth is bounded. */
export function encode(v: unknown, table: Map<string, (...a: unknown[]) => unknown>, path = '', depth = 0, seen = new WeakSet<object>()): unknown {
  if (typeof v === 'function') { const id = path || `f${table.size}`; table.set(id, v as (...a: unknown[]) => unknown); return { [FN]: id } satisfies FnRef; }
  if (v === null || typeof v !== 'object') return typeof v === 'symbol' || typeof v === 'bigint' ? undefined : v;
  if (depth > 60 || seen.has(v)) return undefined;
  seen.add(v);
  try {
    if (Array.isArray(v)) return v.map((x, i) => encode(x, table, `${path}[${i}]`, depth + 1, seen));
    if (v instanceof Set) return new Set([...v].map((x, i) => encode(x, table, `${path}{${i}}`, depth + 1, seen)));
    if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, encode(x, table, `${path}<${String(k)}>`, depth + 1, seen)]));
    const o: Record<string, unknown> = {};
    const key = (v as { key?: unknown }).key;
    const base = typeof key === 'string' && (v as { type?: unknown }).type === 'element' ? `${key}` : path;
    for (const k of Object.keys(v)) { if (k === '__proto__') continue; const x = (v as Record<string, unknown>)[k]; if (x !== undefined) o[k] = encode(x, table, `${base}.${k}`, depth + 1, seen); }
    return o;
  } finally { seen.delete(v); }
}
/** Restores function stubs from ids. `invoke` is how the shell asks the Worker to run the real function. */
export function decode(v: unknown, invoke: (id: string, args: unknown[]) => unknown, depth = 0): unknown {
  if (v === null || typeof v !== 'object' || depth > 60) return v;
  if (isFnRef(v)) { const id = v[FN]; return (...args: unknown[]) => invoke(id, args); }
  if (Array.isArray(v)) return v.map((x) => decode(x, invoke, depth + 1));
  if (v instanceof Set) return new Set([...v].map((x) => decode(x, invoke, depth + 1)));
  if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, decode(x, invoke, depth + 1)]));
  const o: Record<string, unknown> = {};
  for (const k of Object.keys(v)) o[k] = decode((v as Record<string, unknown>)[k], invoke, depth + 1);
  return o;
}
/** Makes UI-event arguments safe to send: plain data only (DOM nodes, functions and cycles dropped), bounded. */
export function plainArgs(args: unknown[]): unknown[] { return args.slice(0, 4).map((a) => { try { return structuredClone(JSON.parse(JSON.stringify(a ?? null, (k, x) => (typeof x === 'function' || (typeof Node !== 'undefined' && x instanceof Node) || k === 'target' || k === 'currentTarget' || k === 'nativeEvent' ? undefined : x)))); } catch { return null; } }); }
