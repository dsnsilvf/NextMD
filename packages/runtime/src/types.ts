import type { Expr } from '@nextmd/core';

/**
 * Best-effort static types for expressions. `any` means "unknown": the checker only ever reports a problem when it is CERTAIN
 * of the types involved, so every finding is a real mismatch of the written expression (never a guess about runtime data).
 * State variables take the type of their initializer; they can still drift at runtime (reported as `state-type-drift` on assignments).
 */
export type T = 'number' | 'string' | 'boolean' | 'list' | 'object' | 'null' | 'any';

const N: T = 'number', S: T = 'string', B: T = 'boolean', L: T = 'list', O: T = 'object', A: T = 'any';
/** return type, then the expected type of the first argument (when it matters). */
type Sig = [ret: T, arg0?: T];
const MATH: Record<string, Sig> = { round: [N, N], floor: [N, N], ceil: [N, N], abs: [N, N], sqrt: [N, N], pow: [N, N], clamp: [N, N], sin: [N, N], cos: [N, N], log: [N, N], min: [N], max: [N] };
const STR: Record<string, Sig> = { upper: [S], lower: [S], trim: [S], includes: [B], replace: [S], split: [L] };
const LIST: Record<string, Sig> = {
  len: [N], sum: [N, L], avg: [N, L], range: [L], sort: [L, L], reverse: [L, L], join: [S, L], includes: [B, L], first: [A, L], last: [A, L], slice: [L, L], push: [L, L], remove: [L, L],
  where: [L, L], filter: [L, L], find: [A, L], some: [B, L], every: [B, L], count: [N, L], indexOf: [N, L], sortBy: [L, L], unique: [L, L], pluck: [L, L],
  sumBy: [N, L], avgBy: [N, L], minBy: [N, L], maxBy: [N, L], groupBy: [O, L], countBy: [O, L], update: [L, L], removeBy: [L, L], toggle: [L, L], pairs: [L], keys: [L], values: [L],
};
const FORMAT: Record<string, Sig> = { currency: [S, N], number: [S, N], percent: [S, N], compact: [S, N], date: [S] };
export const NS_SIGS: Record<string, Record<string, Sig>> = { math: MATH, str: STR, list: LIST, format: FORMAT };
export const GLOBAL_SIGS: Record<string, Sig> = { ...MATH, round: [N, N], len: [N], upper: [S], lower: [S], join: [S, L], number: [N], string: [S], busy: [B], idle: [O], sum: [N, L], avg: [N, L], range: [L], sort: [L, L], reverse: [L, L], currency: [S, N], percent: [S, N], compact: [S, N], date: [S], trim: [S], includes: [B], replace: [S], split: [L], first: [A, L], last: [A, L], slice: [A], push: [L, L], remove: [L, L], where: [L, L], filter: [L, L], find: [A, L], some: [B, L], every: [B, L], count: [N, L], indexOf: [N], sortBy: [L, L], unique: [L, L], pluck: [L, L], sumBy: [N, L], avgBy: [N, L], minBy: [N, L], maxBy: [N, L], groupBy: [O, L], countBy: [O, L], pairs: [L], keys: [L], values: [L], update: [L, L], removeBy: [L, L], toggle: [L, L] };
delete (GLOBAL_SIGS as Record<string, unknown>).min; delete (GLOBAL_SIGS as Record<string, unknown>).max;

export interface TypeEnv { get(name: string): T | undefined; /** Per-validation cache (an expression node sits at one fixed place, so its type is fixed within one validation). */ memo: WeakMap<Expr, T> }
export const typeOfLiteral = (v: unknown): T => (v === null ? 'null' : typeof v === 'number' ? 'number' : typeof v === 'string' ? 'string' : typeof v === 'boolean' ? 'boolean' : 'any');

export function inferType(e: Expr, env: TypeEnv): T {
  const hit = env.memo.get(e);
  if (hit !== undefined) return hit;
  const t = infer(e, env);
  env.memo.set(e, t);
  return t;
}
function infer(e: Expr, env: TypeEnv): T {
  switch (e.type) {
    case 'Literal': return typeOfLiteral(e.value);
    case 'Identifier': return env.get(e.name) ?? 'any';
    case 'Array': return 'list';
    case 'Object': return 'object';
    case 'Unary': return e.op === '!' ? 'boolean' : 'number';
    case 'Binary': {
      if (e.op === '==' || e.op === '!=' || e.op === '<' || e.op === '>' || e.op === '<=' || e.op === '>=') return 'boolean';
      if (e.op === '-' || e.op === '*' || e.op === '/' || e.op === '%' || e.op === '**') return 'number';
      const l = inferType(e.left, env), r = inferType(e.right, env);
      if (e.op === '+') return l === 'string' || r === 'string' ? 'string' : l === 'number' && r === 'number' ? 'number' : l === 'list' && r === 'list' ? 'list' : 'any';
      return l === r ? l : 'any';                                       // && || ?? return one of the operands
    }
    case 'Conditional': { const a = inferType(e.then, env), b = inferType(e.else, env); return a === b ? a : 'any'; }
    case 'Assign': return inferType(e.value, env);
    case 'Call': return sigOf(e)?.[0] ?? 'any';
    default: return 'any';
  }
}
export function sigOf(e: Extract<Expr, { type: 'Call' }>): Sig | undefined {
  const c = e.callee;
  if (c.type === 'Identifier') return Object.hasOwn(GLOBAL_SIGS, c.name) ? GLOBAL_SIGS[c.name] : undefined;
  if (c.type === 'Member' && c.object.type === 'Identifier') { const t = NS_SIGS[c.object.name]; return t && Object.hasOwn(t, c.property) ? t[c.property] : undefined; }
  return undefined;
}
/** `number` accepts numeric strings at runtime, so a string only conflicts when it is certainly not numeric. */
export const compatible = (want: T, got: T, e?: Expr): boolean => {
  if (want === 'any' || got === 'any') return true;
  if (want === got) return true;
  if (want === 'number' && got === 'string') return e?.type === 'Literal' ? typeof e.value === 'string' && e.value.trim() !== '' && Number.isFinite(Number(e.value)) : !(e?.type === 'Call' || e?.type === 'Binary');   // a variable holding "5" is fine; a formatted/concatenated string is not
  return false;
};
