import type { Expr, Span } from '@nextmd/core';
import { BLOCKED_KEYS, isColorWord, nearest } from '@nextmd/core';
import { callMethod, findMethod, methodsFor, receiverOf } from './methods';
import { FnError, GLOBAL_FUNCTIONS, NAMESPACES, NativeFn } from './functions';

export interface Limits {
  maxSteps: number; maxDepth: number; maxIterations: number; maxNodes: number; maxStringLength: number; maxArrayLength: number; maxComponentDepth: number; /** Geometry shapes per @canvas */ maxCanvasItems: number; /** Shapes per @canvas that may animate at once */ maxAnimatedShapes: number;
  /** Total interpreter work per render (or per triggered action), including the cost of built-in list/string functions. Shared by every expression in that pass. */
  maxOperations: number;
}
export const DEFAULT_LIMITS: Limits = { maxSteps: 20_000, maxDepth: 64, maxIterations: 2_000, maxNodes: 20_000, maxStringLength: 100_000, maxArrayLength: 10_000, maxComponentDepth: 24, maxCanvasItems: 5000, maxAnimatedShapes: 100, maxOperations: 1_000_000 };

export class EvalError extends Error {
  constructor(message: string, public span?: Span, public code = 'eval-error', public hint?: string) { super(message); }
}

export type Lookup = { found: true; value: unknown } | { found: false };
/** A parameter that is passed by reference: `binding` (writable path in the caller's scope) or `action` (run later in the caller's scope). */
export interface Ref { kind: 'binding' | 'action'; expr: Expr; scope: Scope | null }
export class Scope {
  vars = new Map<string, unknown>();
  refs = new Map<string, Ref>();
  constructor(public parent: Scope | null = null) {}
  get(name: string): { kind: 'var'; value: unknown } | { kind: 'ref'; ref: Ref } | undefined {
    for (let s: Scope | null = this; s; s = s.parent) {
      if (s.vars.has(name)) return { kind: 'var', value: s.vars.get(name) };
      const r = s.refs.get(name);
      if (r) return { kind: 'ref', ref: r };
    }
    return undefined;
  }
  /** True for plain variables AND reference parameters (both shadow state). */
  lookup(name: string): Lookup {
    const g = this.get(name);
    return g?.kind === 'var' ? { found: true, value: g.value } : g ? { found: true, value: undefined } : { found: false };
  }
}
export interface Host {
  lookupVar(name: string): Lookup;
  assign(root: string, path: (string | number)[], value: unknown, span: Span): void;
  hasState(name: string): boolean;
  emit(name: string, payload: unknown, into: string | null, span: Span, opts?: { policy?: 'drop' | 'replace' | 'parallel' | 'queue'; timeout?: number }): void;
}
/** `shared` is the pass-wide budget (render / action): exceeding either stops the evaluation with `limit-steps` / `limit-operations`. */
export class Budget { steps = 0; constructor(public max: number, public shared?: Budget) {}
  charge(n: number, span: Span): void {
    this.steps += n;
    if (this.steps > this.max) throw new EvalError('Execution limit exceeded', span, 'limit-steps');
    if (this.shared) { this.shared.steps += n; if (this.shared.steps > this.shared.max) throw new EvalError('Operation budget exceeded for this render', span, 'limit-operations'); }
  }
}
export interface Env { scope: Scope | null; host: Host; budget: Budget; limits: Limits }

export function lookup(env: Env, name: string): Lookup {
  const g = env.scope?.get(name);
  if (g?.kind === 'var') return { found: true, value: g.value };
  if (g?.kind === 'ref') {
    if (g.ref.kind === 'action') throw new EvalError(`"${name}" is an action parameter: it can only be used as an action (click=${name})`, g.ref.expr.span, 'action-as-value');
    return { found: true, value: evaluate(g.ref.expr, { ...env, scope: g.ref.scope }) };
  }
  return env.host.lookupVar(name);
}

const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof NativeFn);

function getMember(obj: unknown, key: string | number, span: Span): unknown {
  if (typeof key === 'string' && BLOCKED_KEYS.has(key)) throw new EvalError(`Access to "${key}" is not allowed`, span, 'blocked-key');
  if (obj === null || obj === undefined) throw new EvalError(`Cannot read "${String(key)}" of ${obj === null ? 'null' : 'undefined'}`, span, 'null-access');
  if (typeof obj === 'string' || Array.isArray(obj)) {
    if (key === 'length') return obj.length;
    if (typeof key === 'number') return Number.isInteger(key) ? (obj as ArrayLike<unknown>)[key] ?? null : null;
    return null;
  }
  if (isPlain(obj)) return Object.hasOwn(obj, key) ? obj[key as string] ?? null : null;
  return null;
}

function num(v: unknown, op: string, span: Span): number {
  if (typeof v === 'number') return v;
  throw new EvalError(`Operator "${op}" expects numbers, got ${v === null ? 'null' : Array.isArray(v) ? 'list' : typeof v}`, span, 'type-error');
}

/** Work performed by a built-in: proportional to the size of list/string/object arguments. */
function callCost(args: unknown[]): number {
  let c = 0;
  for (const a of args) c += Array.isArray(a) ? a.length : typeof a === 'string' ? a.length >> 4 : a !== null && typeof a === 'object' ? Object.keys(a).length : 0;
  return c;
}

function memberOf(e: Extract<Expr, { type: 'Member' }>, o: unknown): unknown {
  if (o && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === null) {
    if (BLOCKED_KEYS.has(e.property) || !Object.hasOwn(o, e.property)) throw new EvalError(`Unknown member "${e.property}"`, e.span, 'unknown-member');
    return (o as Record<string, unknown>)[e.property];
  }
  return getMember(o, e.property, e.span);
}

export function evaluate(e: Expr, env: Env, depth = 0): unknown {
  env.budget.charge(1, e.span);
  if (depth > env.limits.maxDepth) throw new EvalError('Expression too deep', e.span, 'limit-depth');
  const ev = (x: Expr) => evaluate(x, env, depth + 1);
  switch (e.type) {
    case 'Literal': return e.value;
    case 'Identifier': {
      const r = lookup(env, e.name);
      if (r.found) return r.value;
      if (e.name in GLOBAL_FUNCTIONS && Object.hasOwn(GLOBAL_FUNCTIONS, e.name)) return GLOBAL_FUNCTIONS[e.name];
      if (Object.hasOwn(NAMESPACES, e.name)) return NAMESPACES[e.name];
      if (isColorWord(e.name)) return e.name;                  // `bg=ok ? green : red`: palette / semantic color words are plain strings
      throw new EvalError(`Undefined variable "${e.name}"`, e.span, 'undefined-variable');
    }
    case 'Member': {
      const o = ev(e.object);
      if (e.optional && (o === null || o === undefined)) return null;
      return memberOf(e, o);
    }
    case 'Index': {
      const o = ev(e.object), k = ev(e.index);
      if (typeof k !== 'string' && typeof k !== 'number') throw new EvalError('Index must be a string or number', e.span, 'type-error');
      return getMember(o, k, e.span);
    }
    case 'Call': {
      let f: unknown;
      if (e.callee.type === 'Member') {
        const recv = ev(e.callee.object);
        const rk = receiverOf(recv);
        if (rk) {   // familiar method syntax: explicit allowlist keyed by the receiver's runtime type, lowered onto the registered operations
          if (e.args.length > 16) throw new EvalError('Too many arguments', e.span, 'limit-args');
          const meth = findMethod(rk, e.callee.property);
          if (!meth) { const s = nearest(e.callee.property, methodsFor(rk).map((x) => x.name)); throw new EvalError(`Unknown ${rk} method "${e.callee.property}"${s ? `. Did you mean "${s}"?` : ` (available: ${methodsFor(rk).map((x) => x.name).join(', ')})`}`, e.span, 'unknown-method'); }
          const argv = e.args.map(ev);
          env.budget.charge(callCost([recv, ...argv]), e.span);
          try { return checkValue(callMethod(meth, recv, argv, env.limits), env, e.span); } catch (err) {
            if (err instanceof FnError) throw new EvalError(err.message, e.span, 'function-error');
            throw err;
          }
        }
        f = e.callee.optional && (recv === null || recv === undefined) ? null : memberOf(e.callee, recv);
      } else {
        if (e.callee.type === 'Identifier' && !lookup(env, e.callee.name).found && !Object.hasOwn(GLOBAL_FUNCTIONS, e.callee.name) && !Object.hasOwn(NAMESPACES, e.callee.name)) { const s = nearest(e.callee.name, Object.keys(GLOBAL_FUNCTIONS)); throw new EvalError(`Unknown function "${e.callee.name}"`, e.span, 'unknown-function', s ? `Did you mean "${s}"?` : 'Only built-in functions can be called (see docs/functions).'); }
        f = ev(e.callee);
      }
      if (!(f instanceof NativeFn)) throw new EvalError('Only built-in functions can be called', e.span, 'not-callable');
      if (e.args.length > 16) throw new EvalError('Too many arguments', e.span, 'limit-args');
      const argv = e.args.map(ev);
      env.budget.charge(callCost(argv), e.span); // built-ins do O(n) work in one step: charge for it
      try { return checkValue(f.fn(argv, env.limits), env, e.span); } catch (err) {
        if (err instanceof FnError) throw new EvalError(err.message, e.span, 'function-error');
        throw err;
      }
    }
    case 'Unary': {
      const v = ev(e.arg);
      if (e.op === '!') return !truthy(v);
      return e.op === '-' ? -num(v, '-', e.span) : num(v, '+', e.span);
    }
    case 'Conditional': return truthy(ev(e.test)) ? ev(e.then) : ev(e.else);
    case 'Array': {
      if (e.items.length > env.limits.maxArrayLength) throw new EvalError('List too large', e.span, 'limit-array');
      return e.items.map(ev);
    }
    case 'Object': {
      const o: Record<string, unknown> = {};
      for (const { key, value } of e.entries) {
        if (BLOCKED_KEYS.has(key)) throw new EvalError(`Key "${key}" is not allowed`, e.span, 'blocked-key');
        o[key] = ev(value);
      }
      return o;
    }
    case 'Binary': return binary(e, env, ev);
    case 'Assign': throw new EvalError('Assignments are only allowed in event handlers (e.g. click=count += 1)', e.span, 'assign-not-allowed');
  }
}

export const truthy = (v: unknown): boolean => !(v === null || v === undefined || v === false || v === 0 || v === '' || (typeof v === 'number' && Number.isNaN(v)));

function checkValue(v: unknown, env: Env, span: Span): unknown {
  if (typeof v === 'string' && v.length > env.limits.maxStringLength) throw new EvalError('String too long', span, 'limit-string');
  if (Array.isArray(v) && v.length > env.limits.maxArrayLength) throw new EvalError('List too large', span, 'limit-array');
  if (typeof v === 'number' && !Number.isFinite(v)) throw new EvalError('Result is not a finite number', span, 'not-finite');
  return v;
}

function binary(e: Extract<Expr, { type: 'Binary' }>, env: Env, ev: (x: Expr) => unknown): unknown {
  const { op } = e;
  if (op === '&&') { const l = ev(e.left); return truthy(l) ? ev(e.right) : l; }
  if (op === '||') { const l = ev(e.left); return truthy(l) ? l : ev(e.right); }
  if (op === '??') { const l = ev(e.left); return l === null || l === undefined ? ev(e.right) : l; }
  const l = ev(e.left), r = ev(e.right);
  switch (op) {
    case '+':
      if (typeof l === 'number' && typeof r === 'number') return checkValue(l + r, env, e.span);
      if (Array.isArray(l) && Array.isArray(r)) return checkValue([...l, ...r], env, e.span);
      if ((typeof l === 'string' || typeof r === 'string') && !isObj(l) && !isObj(r)) return checkValue(show(l) + show(r), env, e.span);
      throw new EvalError(`Cannot add ${typeName(l)} and ${typeName(r)}`, e.span, 'type-error');
    case '-': return checkValue(num(l, op, e.span) - num(r, op, e.span), env, e.span);
    case '*': return checkValue(num(l, op, e.span) * num(r, op, e.span), env, e.span);
    case '/': { const d = num(r, op, e.span); if (d === 0) throw new EvalError('Division by zero', e.span, 'div-zero'); return checkValue(num(l, op, e.span) / d, env, e.span); }
    case '%': { const d = num(r, op, e.span); if (d === 0) throw new EvalError('Division by zero', e.span, 'div-zero'); return num(l, op, e.span) % d; }
    case '**': return checkValue(num(l, op, e.span) ** num(r, op, e.span), env, e.span);
    case '==': return l === r;
    case '!=': return l !== r;
    case '<': case '>': case '<=': case '>=': {
      if (!((typeof l === 'number' && typeof r === 'number') || (typeof l === 'string' && typeof r === 'string')))
        throw new EvalError(`Cannot compare ${typeName(l)} with ${typeName(r)}`, e.span, 'type-error');
      return op === '<' ? l < r : op === '>' ? l > r : op === '<=' ? l <= r : l >= r;
    }
  }
  throw new EvalError(`Unknown operator ${op}`, e.span);
}
const isObj = (v: unknown) => typeof v === 'object' && v !== null;
const typeName = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'list' : typeof v);
/** Text representation used by interpolation and string concatenation. */
export function show(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return JSON.stringify(v, (_k, x) => (x instanceof NativeFn ? undefined : x)) ?? '';
  return String(v);
}

// ---------- actions (event handlers) ----------
/** Resolves an assignment target to a state root + path. Binding parameters are followed back to the caller's state. `scope` is where the final root is resolved. */
export function assignPath(target: Expr, env: Env): { root: string; path: (string | number)[]; scope: Scope | null } {
  const path: (string | number)[] = [];
  let cur: Expr = target;
  while (cur.type !== 'Identifier') {
    if (cur.type === 'Member') { path.unshift(cur.property); cur = cur.object; }
    else if (cur.type === 'Index') {
      const k = evaluate(cur.index, env);
      if (typeof k !== 'string' && typeof k !== 'number') throw new EvalError('Index must be a string or number', cur.span, 'type-error');
      path.unshift(k); cur = cur.object;
    } else throw new EvalError('Invalid assignment target', target.span, 'invalid-assign');
  }
  const g = env.scope?.get(cur.name);
  if (g?.kind === 'ref') {
    if (g.ref.kind !== 'binding') throw new EvalError(`"${cur.name}" is an action parameter and cannot be assigned`, target.span, 'readonly');
    const base = assignPath(g.ref.expr, { ...env, scope: g.ref.scope });
    return { root: base.root, path: [...base.path, ...path], scope: base.scope };
  }
  return { root: cur.name, path, scope: env.scope };
}

export function execute(e: Expr, env: Env): void {
  switch (e.type) {
    case 'Assign': {
      const { root, path, scope: rs } = assignPath(e.target, env);
      if (rs?.lookup(root).found) throw new EvalError(`"${root}" is a loop variable or parameter and is read-only`, e.span, 'readonly', `Assign to a top-level @state instead, or declare the parameter as \`${root}: binding\` and pass a @state variable`);
      if (!env.host.hasState(root)) throw new EvalError(`Cannot assign to "${root}": only @state variables are writable`, e.span, 'not-state', `Declare it at the top level: @state ${root} = 0`);
      let v = evaluate(e.value, env);
      if (e.op !== '=') {
        const cur = evaluate(e.target, env);
        const synth = (x: unknown): Expr => ({ type: 'Literal', value: x as never, span: e.span });
        v = evaluate({ type: 'Binary', op: e.op[0] as '+', left: synth(cur), right: synth(v), span: e.span }, env);
      }
      env.host.assign(root, path, v, e.span);
      return;
    }
    case 'Identifier': {
      const g = env.scope?.get(e.name);
      if (g?.kind === 'ref' && g.ref.kind === 'action') { execute(g.ref.expr, { ...env, scope: g.ref.scope }); return; }
      evaluate(e, env); return;
    }
    case 'Call': {
      if (e.callee.type === 'Identifier' && e.callee.name === 'emit' && !lookup(env, 'emit').found) {
        const [name, payload, into, o] = e.args.map((a) => evaluate(a, env));
        if (typeof name !== 'string' || !/^[a-z][\w.-]{0,63}$/i.test(name)) throw new EvalError('emit: event name must be a short string like "order.submit"', e.span, 'bad-event');
        if (into !== undefined && into !== null && (typeof into !== 'string' || !env.host.hasState(into))) throw new EvalError('emit: third argument must be the name of a @state variable', e.span, 'bad-event');
        let opts: { policy?: 'drop' | 'replace' | 'parallel' | 'queue'; timeout?: number } | undefined;
        if (o !== undefined && o !== null) {
          const oo = o as Record<string, unknown>;
          if (typeof o !== 'object' || Array.isArray(o)) throw new EvalError('emit: 4th argument must be an options object like { policy: "drop", timeout: 5000 }', e.span, 'bad-event');
          for (const k of Object.keys(oo)) if (k !== 'policy' && k !== 'timeout') throw new EvalError(`emit: unknown option "${k}" (use policy, timeout)`, e.span, 'bad-event');
          if (oo.policy !== undefined && !['drop', 'replace', 'parallel', 'queue'].includes(String(oo.policy))) throw new EvalError('emit: policy must be drop, replace, parallel or queue', e.span, 'bad-event');
          if (oo.timeout !== undefined && !(typeof oo.timeout === 'number' && oo.timeout >= 0 && oo.timeout <= 600000)) throw new EvalError('emit: timeout must be a number of milliseconds (0..600000)', e.span, 'bad-event');
          opts = { policy: oo.policy as never, timeout: oo.timeout as number | undefined };
        }
        env.host.emit(name, payload ?? null, (into as string | null | undefined) ?? null, e.span, opts);
        return;
      }
      evaluate(e, env); return;
    }
    case 'Array': e.items.forEach((x) => execute(x, env)); return;
    case 'Conditional': execute(truthy(evaluate(e.test, env)) ? e.then : e.else, env); return;
    default: evaluate(e, env);
  }
}
