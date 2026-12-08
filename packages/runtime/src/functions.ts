import { sanitizeColor } from '@nextmd/core';

/** A function that user code may call. Only instances of this class are callable. */
export class NativeFn {
  constructor(public name: string, public fn: (args: unknown[], limits: FnLimits) => unknown) {}
}
export interface FnLimits { maxArrayLength: number; maxStringLength: number }
export class FnError extends Error {}

const num = (v: unknown, name: string): number => {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  throw new FnError(`${name}: expected a number, got ${v === null ? 'null' : typeof v}`);
};
const arr = (v: unknown, name: string): unknown[] => { if (Array.isArray(v)) return v; throw new FnError(`${name}: expected a list`); };
const str = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const fn = (name: string, f: NativeFn['fn']) => new NativeFn(name, f);
const ns = (o: Record<string, NativeFn>) => Object.freeze(Object.assign(Object.create(null) as Record<string, NativeFn>, o));
const nums = (a: unknown[], name: string) => (a.length === 1 && Array.isArray(a[0]) ? a[0] : a).map((x) => num(x, name));
const safeIntl = <T>(f: () => T): T => { try { return f(); } catch (e) { throw new FnError(e instanceof Error ? e.message : 'formatting error'); } };
const colorArg = (v: unknown): string => { const c = sanitizeColor(v); if (!c) throw new FnError(`gradient: invalid color "${str(v)}"`); return c; };

const lin = (a: unknown[], who: string): Gradient => {
  const last = a.at(-1), angle = typeof last === 'number' ? last : 90, stops = (typeof last === 'number' ? a.slice(0, -1) : a).map(colorArg);
  if (stops.length < 2 || stops.length > 8) throw new FnError(`${who}: needs 2 to 8 colors`);
  return { type: 'gradient', kind: 'linear', stops, angle };
};
export interface Gradient { type: 'gradient'; kind: 'linear' | 'radial'; stops: string[]; angle: number }

const base = {
  idle: fn('idle', () => ({ status: 'idle' })),
  busy: fn('busy', ([r]) => !!r && typeof r === 'object' && (r as { status?: unknown }).status === 'pending'),
  round: fn('round', ([v, d]) => { const k = 10 ** Math.min(Math.max(Number(d ?? 0), 0), 10); return Math.round(num(v, 'round') * k) / k; }),
  floor: fn('floor', ([v]) => Math.floor(num(v, 'floor'))),
  ceil: fn('ceil', ([v]) => Math.ceil(num(v, 'ceil'))),
  abs: fn('abs', ([v]) => Math.abs(num(v, 'abs'))),
  sqrt: fn('sqrt', ([v]) => Math.sqrt(num(v, 'sqrt'))),
  pow: fn('pow', ([a, b]) => Math.pow(num(a, 'pow'), num(b, 'pow'))),
  min: fn('min', (a) => Math.min(...nums(a, 'min'))),
  max: fn('max', (a) => Math.max(...nums(a, 'max'))),
  clamp: fn('clamp', ([v, lo, hi]) => Math.min(Math.max(num(v, 'clamp'), num(lo, 'clamp')), num(hi, 'clamp'))),
  sum: fn('sum', (a) => nums(a, 'sum').reduce((x, y) => x + y, 0)),
  avg: fn('avg', (a) => { const n = nums(a, 'avg'); return n.length ? n.reduce((x, y) => x + y, 0) / n.length : 0; }),
  len: fn('len', ([v]) => (typeof v === 'string' || Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0)),
  range: fn('range', ([a, b], l) => {
    const [from, to] = b === undefined ? [0, num(a, 'range')] : [num(a, 'range'), num(b, 'range')];
    if (to - from > l.maxArrayLength) throw new FnError('range: list too large');
    return Array.from({ length: Math.max(0, Math.ceil(to - from)) }, (_, i) => from + i);
  }),
  upper: fn('upper', ([v]) => str(v).toUpperCase()),
  lower: fn('lower', ([v]) => str(v).toLowerCase()),
  join: fn('join', ([v, s]) => arr(v, 'join').map(str).join(s === undefined ? ', ' : str(s))),
  sort: fn('sort', ([v]) => [...arr(v, 'sort')].sort((a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : str(a).localeCompare(str(b))))),
  reverse: fn('reverse', ([v]) => [...arr(v, 'reverse')].reverse()),
  number: fn('number', ([v]) => num(v, 'number')),
  string: fn('string', ([v]) => str(v)),
  gradient: fn('gradient', (a): Gradient => lin(a, 'gradient')),
  linear: fn('linear', (a): Gradient => lin(a, 'linear')),
  radial: fn('radial', (a): Gradient => {
    const stops = a.map(colorArg);
    if (stops.length < 2 || stops.length > 8) throw new FnError('radial: needs 2 to 8 colors');
    return { type: 'gradient', kind: 'radial', stops, angle: 0 };
  }),
};

const DEFAULT_LOCALE = 'pt-BR';
const format = ns({
  currency: fn('format.currency', ([v, cur, loc]) => {
    const c = str(cur ?? 'BRL').toUpperCase();
    if (!/^[A-Z]{3}$/.test(c)) throw new FnError('format.currency: invalid currency code');
    return safeIntl(() => new Intl.NumberFormat(str(loc ?? DEFAULT_LOCALE), { style: 'currency', currency: c }).format(num(v, 'format.currency')));
  }),
  number: fn('format.number', ([v, d, loc]) => {
    const dd = Math.min(Math.max(Number(d ?? 0), 0), 20);
    return safeIntl(() => new Intl.NumberFormat(str(loc ?? DEFAULT_LOCALE), { minimumFractionDigits: dd, maximumFractionDigits: dd }).format(num(v, 'format.number')));
  }),
  percent: fn('format.percent', ([v, d]) => {
    const dd = Math.min(Math.max(Number(d ?? 0), 0), 20);
    return safeIntl(() => new Intl.NumberFormat(DEFAULT_LOCALE, { style: 'percent', minimumFractionDigits: dd, maximumFractionDigits: dd }).format(num(v, 'format.percent')));
  }),
  compact: fn('format.compact', ([v]) => safeIntl(() => new Intl.NumberFormat(DEFAULT_LOCALE, { notation: 'compact' }).format(num(v, 'format.compact')))),
  date: fn('format.date', ([v, style]) => {
    const d = new Date(typeof v === 'number' || typeof v === 'string' ? v : NaN);
    if (Number.isNaN(d.getTime())) throw new FnError('format.date: invalid date');
    const s = str(style ?? 'medium');
    if (!['short', 'medium', 'long', 'full'].includes(s)) throw new FnError('format.date: style must be short|medium|long|full');
    return safeIntl(() => new Intl.DateTimeFormat(DEFAULT_LOCALE, { dateStyle: s as 'short', timeZone: 'UTC' }).format(d));
  }),
});
const math = ns({
  round: base.round, floor: base.floor, ceil: base.ceil, abs: base.abs, sqrt: base.sqrt, pow: base.pow, min: base.min, max: base.max, clamp: base.clamp,
  sin: fn('math.sin', ([v]) => Math.sin(num(v, 'math.sin'))), cos: fn('math.cos', ([v]) => Math.cos(num(v, 'math.cos'))),
  log: fn('math.log', ([v]) => Math.log(num(v, 'math.log'))),
});
const strNs = ns({
  upper: base.upper, lower: base.lower, len: base.len,
  trim: fn('str.trim', ([v]) => str(v).trim()),
  includes: fn('str.includes', ([v, s]) => str(v).includes(str(s))),
  replace: fn('str.replace', ([v, a, b]) => str(v).split(str(a)).join(str(b))),
  split: fn('str.split', ([v, s], l) => { const r = str(v).split(str(s ?? ',')); if (r.length > l.maxArrayLength) throw new FnError('str.split: too many parts'); return r; }),
  startsWith: fn('str.startsWith', ([v, s]) => str(v).startsWith(str(s))),
  endsWith: fn('str.endsWith', ([v, s]) => str(v).endsWith(str(s))),
  replaceFirst: fn('str.replaceFirst', ([v, a, b]) => str(v).replace(str(a), () => str(b))),
  slice: fn('str.slice', ([v, a, b]) => str(v).slice(Number(a ?? 0), b === undefined ? undefined : Number(b))),
});

// ---- collection operations: declarative, no lambdas. Fields are NAMES ("price", "owner.name"), never code.
const BAD = new Set(['__proto__', 'constructor', 'prototype']);
const getPath = (o: unknown, path: unknown): unknown => {
  if (path === null || path === undefined || path === '') return o;
  let cur: unknown = o;
  for (const k of String(path).split('.')) {
    if (BAD.has(k) || cur === null || typeof cur !== 'object' || !Object.hasOwn(cur, k)) return null;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
};
const cmp = (a: unknown, b: unknown): number => {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return str(a).localeCompare(str(b), undefined, { numeric: true, sensitivity: 'base' });
};
const OPS = ['==', '!=', '<', '<=', '>', '>=', 'contains', 'startsWith', 'in'] as const;
const test = (v: unknown, op: string, x: unknown): boolean => {
  switch (op) {
    case '==': return v === x || (v !== null && x !== null && typeof v !== 'object' && typeof x !== 'object' && str(v) === str(x));
    case '!=': return !test(v, '==', x);
    case '<': return v !== null && v !== undefined && cmp(v, x) < 0;
    case '<=': return v !== null && v !== undefined && cmp(v, x) <= 0;
    case '>': return v !== null && v !== undefined && cmp(v, x) > 0;
    case '>=': return v !== null && v !== undefined && cmp(v, x) >= 0;
    case 'contains': return Array.isArray(v) ? v.some((y) => test(y, '==', x)) : str(v).toLowerCase().includes(str(x).toLowerCase());
    case 'startsWith': return str(v).toLowerCase().startsWith(str(x).toLowerCase());
    case 'in': return Array.isArray(x) && x.some((y) => test(v, '==', y));
    default: throw new FnError(`unknown operator "${op}" (use ${OPS.join(' ')})`);
  }
};
/** (field, value) → equality; (field, op, value) → comparison; (field) alone → truthiness. */
const pred = (rest: unknown[], name: string): ((item: unknown) => boolean) => {
  const [field, a, b] = rest;
  if (rest.length === 0) return (it) => it !== null && it !== undefined && it !== false && it !== 0 && it !== '';
  if (rest.length === 1) return (it) => { const v = getPath(it, field); return v !== null && v !== undefined && v !== false && v !== 0 && v !== ''; };
  if (rest.length === 2) return (it) => test(getPath(it, field), '==', a);
  if (!(OPS as readonly string[]).includes(String(a))) throw new FnError(`${name}: unknown operator "${str(a)}" (use ${OPS.join(' ')})`);
  return (it) => test(getPath(it, field), String(a), b);
};
const cap = (a: unknown[], lim: FnLimits, name: string) => { if (a.length > lim.maxArrayLength) throw new FnError(`${name}: result too large`); return a; };
const keyOf = (v: unknown) => (v === null || v === undefined ? '' : str(v));
const numbersBy = (l: unknown, field: unknown, name: string) => arr(l, name).map((it) => getPath(it, field)).filter((v) => v !== null && v !== undefined && v !== '').map((v) => num(v, name));
const list = ns({
  len: base.len, sum: base.sum, avg: base.avg, min: base.min, max: base.max, range: base.range, sort: base.sort, reverse: base.reverse, join: base.join,
  includes: fn('list.includes', ([l, v]) => arr(l, 'list.includes').includes(v)),
  at: fn('list.at', ([l, i]) => { const a = arr(l, 'list.at'); const k = Math.trunc(num(i, 'list.at')); return a.at(k) ?? null; }),
  first: fn('list.first', ([l]) => arr(l, 'list.first')[0] ?? null),
  last: fn('list.last', ([l]) => arr(l, 'list.last').at(-1) ?? null),
  slice: fn('list.slice', ([l, a, b]) => arr(l, 'list.slice').slice(Number(a ?? 0), b === undefined ? undefined : Number(b))),
  push: fn('list.push', ([l, v], lim) => { const a = arr(l, 'list.push'); if (a.length >= lim.maxArrayLength) throw new FnError('list.push: list too large'); return [...a, v]; }),
  remove: fn('list.remove', ([l, i]) => arr(l, 'list.remove').filter((_, k) => k !== Number(i))),

  where: fn('list.where', ([l, ...rest], lim) => { const p = pred(rest, 'list.where'); return cap(arr(l, 'list.where').filter(p), lim, 'list.where'); }),
  filter: fn('list.filter', ([l, ...rest], lim) => { const p = pred(rest, 'list.filter'); return cap(arr(l, 'list.filter').filter(p), lim, 'list.filter'); }),
  find: fn('list.find', ([l, ...rest]) => { const p = pred(rest, 'list.find'); return arr(l, 'list.find').find(p) ?? null; }),
  some: fn('list.some', ([l, ...rest]) => { const p = pred(rest, 'list.some'); return arr(l, 'list.some').some(p); }),
  every: fn('list.every', ([l, ...rest]) => { const p = pred(rest, 'list.every'); return arr(l, 'list.every').every(p); }),
  count: fn('list.count', ([l, ...rest]) => { const a = arr(l, 'list.count'); return rest.length ? a.filter(pred(rest, 'list.count')).length : a.length; }),
  indexOf: fn('list.indexOf', ([l, ...rest]) => arr(l, 'list.indexOf').findIndex(pred(rest, 'list.indexOf'))),
  sortBy: fn('list.sortBy', ([l, field, dir], lim) => {
    const d = dir === undefined || dir === null ? 'asc' : str(dir).toLowerCase();
    if (d !== 'asc' && d !== 'desc') throw new FnError('list.sortBy: direction must be "asc" or "desc"');
    return cap([...arr(l, 'list.sortBy')].sort((x, y) => (d === 'desc' ? -1 : 1) * cmp(getPath(x, field), getPath(y, field))), lim, 'list.sortBy');
  }),
  search: fn('list.search', ([l, q, fields], lim) => {
    const needle = str(q).trim().toLowerCase();
    const a = arr(l, 'list.search');
    if (!needle) return cap([...a], lim, 'list.search');
    const names = fields === undefined || fields === null ? null : (Array.isArray(fields) ? fields : [fields]).map(str);
    // Arguments are (list, QUERY, fields?). Passing the field name first (`list.search(rows, "name", q)`) used to return an empty list silently; a field that no item has is a mistake, so say so.
    if (names && a.length > 0 && a.every((it) => it !== null && typeof it === 'object') && !names.some((k) => a.some((it) => Object.hasOwn(it as object, k) || (getPath(it, k) ?? undefined) !== undefined))) throw new FnError(`list.search: no item has the field ${names.map((k) => JSON.stringify(k)).join(', ')}. Arguments are list.search(list, query, ["field"]): the text to look for comes second, the optional field names third`);
    const texts = (it: unknown): string[] => (it !== null && typeof it === 'object' ? (names ?? Object.keys(it)).map((k) => getPath(it, k)).filter((v) => v !== null && typeof v !== 'object').map(str) : [str(it)]);
    return cap(a.filter((it) => texts(it).some((t) => t.toLowerCase().includes(needle))), lim, 'list.search');
  }),
  unique: fn('list.unique', ([l, field], lim) => {
    const seen = new Set<string>(); const out: unknown[] = [];
    for (const it of arr(l, 'list.unique')) { const k = keyOf(getPath(it, field)); if (!seen.has(k)) { seen.add(k); out.push(field === undefined || field === null ? it : it); } }
    return cap(out, lim, 'list.unique');
  }),
  values: fn('list.values', ([l, field], lim) => cap([...new Set(arr(l, 'list.values').map((it) => getPath(it, field)))], lim, 'list.values')),
  groupBy: fn('list.groupBy', ([l, field], lim) => {
    const o = Object.create(null) as Record<string, unknown[]>;
    for (const it of arr(l, 'list.groupBy')) { const k = keyOf(getPath(it, field)); if (BAD.has(k)) continue; (o[k] ??= []).push(it); }
    if (Object.keys(o).length > lim.maxArrayLength) throw new FnError('list.groupBy: too many groups');
    return o;
  }),
  countBy: fn('list.countBy', ([l, field], lim) => {
    const o = Object.create(null) as Record<string, number>;
    for (const it of arr(l, 'list.countBy')) { const k = keyOf(getPath(it, field)); if (BAD.has(k)) continue; o[k] = (o[k] ?? 0) + 1; }
    if (Object.keys(o).length > lim.maxArrayLength) throw new FnError('list.countBy: too many groups');
    return o;
  }),
  sumBy: fn('list.sumBy', ([l, field]) => numbersBy(l, field, 'list.sumBy').reduce((a, b) => a + b, 0)),
  avgBy: fn('list.avgBy', ([l, field]) => { const n = numbersBy(l, field, 'list.avgBy'); return n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0; }),
  minBy: fn('list.minBy', ([l, field]) => { const n = numbersBy(l, field, 'list.minBy'); return n.length ? Math.min(...n) : null; }),
  maxBy: fn('list.maxBy', ([l, field]) => { const n = numbersBy(l, field, 'list.maxBy'); return n.length ? Math.max(...n) : null; }),
  /** { a: [..], b: [..] } or { a: 3 } → [{ label, value }] ready for `chart.*(data=…)`. Lists count their items. */
  pairs: fn('list.pairs', ([o], lim) => {
    if (o === null || typeof o !== 'object' || Array.isArray(o)) throw new FnError('list.pairs: expected an object');
    return cap(Object.entries(o).map(([label, v]) => ({ label, value: Array.isArray(v) ? v.length : v })), lim, 'list.pairs');
  }),
  keys: fn('list.keys', ([o]) => { if (o === null || typeof o !== 'object' || Array.isArray(o)) throw new FnError('list.keys: expected an object'); return Object.keys(o); }),
  /** Immutable CRUD helpers: return a new list. */
  update: fn('list.update', ([l, field, value, patch], lim) => {
    if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) throw new FnError('list.update: the 4th argument must be an object of changes');
    for (const k of Object.keys(patch)) if (BAD.has(k)) throw new FnError(`list.update: key "${k}" is not allowed`);
    const p = pred([field, value], 'list.update');
    return cap(arr(l, 'list.update').map((it) => (it !== null && typeof it === 'object' && !Array.isArray(it) && p(it) ? { ...(it as object), ...(patch as object) } : it)), lim, 'list.update');
  }),
  removeBy: fn('list.removeBy', ([l, ...rest], lim) => { const p = pred(rest, 'list.removeBy'); return cap(arr(l, 'list.removeBy').filter((it) => !p(it)), lim, 'list.removeBy'); }),
  toggle: fn('list.toggle', ([l, v], lim) => { const a = arr(l, 'list.toggle'); const i = a.findIndex((x) => test(x, '==', v)); return cap(i >= 0 ? a.filter((_, k) => k !== i) : [...a, v], lim, 'list.toggle'); }),
  pluck: fn('list.pluck', ([l, k]) => arr(l, 'list.pluck').map((o) => (o && typeof o === 'object' && Object.hasOwn(o, str(k)) ? (o as Record<string, unknown>)[str(k)] : null))),
});

export const GLOBAL_FUNCTIONS: Readonly<Record<string, NativeFn>> = Object.freeze({ ...base });
export const NAMESPACES: Readonly<Record<string, Readonly<Record<string, NativeFn>>>> = Object.freeze({ format, math, str: strNs, list });
export const GLOBAL_NAMES: ReadonlySet<string> = new Set([...Object.keys(GLOBAL_FUNCTIONS), ...Object.keys(NAMESPACES)]);
