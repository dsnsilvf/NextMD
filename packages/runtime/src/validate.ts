// (breakpoints come from @nextmd/core)
import type { Capabilities, ComponentSpec, Diagnostic, Document, Expr, Node, Registry, Span } from '@nextmd/core';
import { bindMismatch } from './resolve';
import { CHART_INAPPLICABLE } from './chart-options';
const STYLE_ONLY = new Set(['style', 'variant', 'useTheme', 'theme']);
const CANVAS_PASS = new Set(['animation', 'keyframe', 'emit', 'slot', 'fill', 'tooltip']);   // not drawn but legitimate inside a canvas block
import { ICON_NAMES, isVisualState, BREAKPOINTS, isColorWord, isStyleProp, styleProp, isMotionTimeline, componentAllowed, has, findProp, nearest, positionalProps, propAlias, resolveCapabilities, sanitizeColor } from '@nextmd/core';
import { GLOBAL_FUNCTIONS, GLOBAL_NAMES, NAMESPACES } from './functions';
import { METHODS, METHOD_NAMES, findMethod, methodsFor } from './methods';
import { compatible, inferType, sigOf, type T, type TypeEnv } from './types';

/** Static semantic validation: components, props, names in scope, cycles, assignment targets. */
const dym = (name: string, cands: Iterable<string>, rest = ''): string | undefined => { const m = nearest(name, cands); return m ? `Did you mean "${m}"?${rest}` : rest.trim() || undefined; };
const usesSlot = (ns: readonly Node[], depth = 0): boolean => depth < 60 && ns.some((c) => {
  if (c.type === 'Element' && c.name === 'slot') return true;
  if (c.type === 'If') return c.branches.some((b) => usesSlot(b.children, depth + 1));
  const kids = (c as { children?: Node[] }).children;
  return Array.isArray(kids) && usesSlot(kids, depth + 1);
});
/** Habits from CSS/SVG/Tailwind that do not exist here, mapped to the property this component really has (only suggested when the component has it). */
const FOREIGN: Record<string, string[]> = { w: ['width'], h: ['height'], bg: ['fill'], color: ['fill', 'stroke'], border: ['stroke'], bw: ['strokeWidth'], borderWidth: ['strokeWidth'], rotation: ['rotate'], bold: ['weight'], background: ['bg', 'fill'], colour: ['fg', 'fill', 'stroke'], bgcolor: ['bg', 'fill'], fontSize: ['fs'], fontWeight: ['weight'], borderRadius: ['rounded', 'radius'] };
const foreignAlt = (name: string, props: string[]) => { const c = (FOREIGN[name] ?? []).filter((x) => props.includes(x)); return c.length ? c.map((x) => `"${x}"`).join(' or ') : undefined; };
/** Common icon names (Lucide/Heroicons/Material) mapped to an existing built-in icon — suggestion-only in diagnostics, never resolved at runtime. */
export const ICON_SUGGESTIONS: Readonly<Record<string, string>> = {
  close: 'x', cancel: 'x', delete: 'trash', add: 'plus',
  pencil: 'edit', pen: 'edit', cog: 'settings', gear: 'settings',
  email: 'mail', envelope: 'mail', person: 'user', profile: 'user',
  'check-circle': 'check', done: 'check', 'arrow-right': 'arrow',
  loading: 'loader', spinner: 'loader', lightning: 'bolt', zap: 'bolt', flash: 'bolt',
  'bar-chart': 'chart', document: 'file', doc: 'file', find: 'search', house: 'home',
  world: 'globe', favorite: 'heart',
};
const HYPHEN_WORDS = new Set(['space', 'between', 'around', 'evenly', 'start', 'end', 'center', 'flex', 'self', 'justify']);
const altEnumProp = (spec: ComponentSpec, propName: string, val: string): string | undefined => {
  for (const o of spec.props) {
    if (o.name === propName) continue;
    const vals = o.type === 'enum' ? o.values : o.universal && styleProp(o.name)?.target === 'self' ? styleProp(o.name)?.values : undefined;
    if (vals?.includes(val)) return `Use ${o.name}=${val} on @${spec.name}`;
  }
  return undefined;
};

export function validate(doc: Document, registry: Registry, caps: Capabilities = resolveCapabilities('full')): Diagnostic[] {
  const out: Diagnostic[] = [];
  const add = (severity: Diagnostic['severity'], code: string, message: string, span: Span, hint?: string) =>
    out.push({ severity, code, message, span, hint, phase: 'semantic' });

  const stateInits = new Map<string, Expr>();
  const states = new Set<string>(), computeds = new Map<string, Expr>(), components = new Map<string, Extract<Node, { type: 'Component' }>>();
  for (const n of doc.children) {
    if (n.type === 'State') { stateInits.set(n.name, n.init); if (states.has(n.name) || computeds.has(n.name)) add('error', 'duplicate-name', `"${n.name}" is already declared`, n.span); states.add(n.name); }
    else if (n.type === 'Computed') { if (states.has(n.name) || computeds.has(n.name)) add('error', 'duplicate-name', `"${n.name}" is already declared`, n.span); computeds.set(n.name, n.expr); }
    else if (n.type === 'Component') {
      if (components.has(n.name)) add('error', 'duplicate-component', `Component "${n.name}" is already declared`, n.span);
      if (registry.has(n.name)) add('warning', 'shadows-native', `Component "${n.name}" shadows a native component`, n.span);
      components.set(n.name, n);
    }
  }
  const globals = new Set([...states, ...computeds.keys(), 'surface']);

  // ---- static types (best effort; see types.ts) ----
  const stateT = new Map<string, T>();
  const noEnv: TypeEnv = { get: () => undefined, memo: new WeakMap() };
  for (const [k, init] of stateInits) { const t = inferType(init, noEnv); stateT.set(k, t === 'null' ? 'any' : t); }
  const compT = new Map<string, T>();
  const resolving = new Set<string>();
  const memo = new WeakMap<Expr, T>();
  const globalEnv: TypeEnv = { memo, get: (n) => {
    if (stateT.has(n)) return stateT.get(n);
    if (compT.has(n)) return compT.get(n);
    const ex = computeds.get(n);
    if (!ex || resolving.has(n)) return undefined;
    resolving.add(n); const t = inferType(ex, globalEnv); resolving.delete(n); compT.set(n, t); return t;
  } };
  /** Names shadowed by loop variables / parameters have unknown type. */
  let shadow = new Set<string>();
  const env: TypeEnv = { memo, get: (n) => (shadow.has(n) ? undefined : globalEnv.get(n)) };
  const num = (x: Expr, what: string) => { const t = inferType(x, env); if (!compatible('number', t, x) || t === 'null') add('warning', 'operator-type', `${what} expects a number but this is ${t === 'null' ? 'null' : `a ${t}`}`, x.span); };
  // Only expression shapes that can be wrong are walked; a bare literal/identifier (the common case) costs nothing.
  const typeCheck = (e: Expr) => {
    if (e.type === 'Literal' || e.type === 'Identifier') return;
    const w = (x: Expr): void => {
      switch (x.type) {
        case 'Binary':
          if (x.op === '-' || x.op === '*' || x.op === '/' || x.op === '%' || x.op === '**') { num(x.left, `Operator "${x.op}"`); num(x.right, `Operator "${x.op}"`); }
          else if (x.op === '<' || x.op === '>' || x.op === '<=' || x.op === '>=') for (const side of [x.left, x.right]) { const t = inferType(side, env); if (t === 'list' || t === 'object') add('warning', 'operator-type', `Operator "${x.op}" compares a ${t}`, side.span); }
          w(x.left); w(x.right); break;
        case 'Unary': if (x.op === '-' || x.op === '+') num(x.arg, `Unary "${x.op}"`); w(x.arg); break;
        case 'Call': {
          const sig = sigOf(x);
          if (sig?.[1] && x.args[0]) { const t = inferType(x.args[0], env); if (!compatible(sig[1], t, x.args[0]) || (t === 'null' && sig[1] !== 'any')) add('warning', 'argument-type', `${x.callee.type === 'Identifier' ? x.callee.name : `${(x.callee as { object: { name: string } }).object.name}.${(x.callee as { property: string }).property}`}() expects a ${sig[1]} as its first argument but this is ${t === 'null' ? 'null' : `a ${t}`}`, x.args[0].span); }
          x.args.forEach(w); if (x.callee.type === 'Member') w(x.callee.object); break;
        }
        case 'Member': { const t = inferType(x.object, env); if (t === 'number' || t === 'boolean') add('warning', 'member-of-primitive', `Reading ".${x.property}" of a ${t}`, x.span); w(x.object); break; }
        case 'Index': { const t = inferType(x.object, env), it = inferType(x.index, env); if (t === 'list' && it === 'string' && x.index.type === 'Literal') add('warning', 'index-type', 'A list is indexed by number, not by a string', x.index.span); w(x.object); w(x.index); break; }
        case 'Conditional': w(x.test); w(x.then); w(x.else); break;
        case 'Array': x.items.forEach(w); break;
        case 'Object': x.entries.forEach((en) => w(en.value)); break;
        case 'Assign': {
          const root = x.target.type === 'Identifier' ? x.target.name : undefined;
          const want = root && !shadow.has(root) ? stateT.get(root) : undefined, got = inferType(x.value, env);
          if (x.op !== '=') { if (x.op !== '+=' || want === 'number') num(x.value, `Operator "${x.op}"`); }
          else if (want && want !== 'any' && got !== 'any' && got !== 'null' && want !== got) add('warning', 'state-type-drift', `"${root}" starts as a ${want} (see @state) but is assigned a ${got}`, x.value.span);
          w(x.value); break;
        }
        default: break;
      }
    };
    w(e);
  };

  // ---- expressions ----
  const freeVars = (e: Expr, scope: Set<string>, sink: (name: string, span: Span) => void) => {
    const w = (x: Expr): void => {
      switch (x.type) {
        case 'Identifier': if (!scope.has(x.name)) sink(x.name, x.span); break;
        case 'Member': w(x.object); break;
        case 'Index': w(x.object); w(x.index); break;
        case 'Call': if (x.callee.type !== 'Identifier') w(x.callee); x.args.forEach(w); break;   // an unknown callee is reported once, as unknown-function, not also as an undefined variable
        case 'Unary': w(x.arg); break;
        case 'Binary': w(x.left); w(x.right); break;
        case 'Conditional': w(x.test); w(x.then); w(x.else); break;
        case 'Array': x.items.forEach(w); break;
        case 'Object': x.entries.forEach((en) => w(en.value)); break;
        case 'Assign': w(x.target); w(x.value); break;
        case 'Literal': break;
      }
    };
    w(e);
  };
  const checkCalls = (e: Expr, action = false) => {
    const w = (x: Expr): void => {
      if (x.type === 'Call') {
        const c = x.callee;
        const okFn = (action && c.type === 'Identifier' && c.name === 'emit') || (c.type === 'Identifier' && Object.hasOwn(GLOBAL_FUNCTIONS, c.name)) ||
          (c.type === 'Member' && c.object.type === 'Identifier' && Object.hasOwn(NAMESPACES, c.object.name) && Object.hasOwn(NAMESPACES[c.object.name]!, c.property));
        const isNs = c.type === 'Member' && c.object.type === 'Identifier' && Object.hasOwn(NAMESPACES, c.object.name) && !globals.has(c.object.name) && !shadow.has(c.object.name);
        if (!okFn && c.type === 'Member' && !isNs) {   // familiar method call: `email.includes("@")` — checked against the explicit allowlist
          const rt = inferType(c.object, env); const rk = rt === 'string' ? 'string' : rt === 'list' ? 'list' : undefined;
          if (!METHOD_NAMES.includes(c.property)) {
            const pool = rk ? methodsFor(rk).map((q) => q.name) : METHOD_NAMES; const sg = nearest(c.property, pool);
            add('error', 'unknown-method', `Unknown method ".${c.property}()"${rk ? ` on a ${rk}` : ''}`, x.span, sg ? `Did you mean "${sg}"?` : `Available${rk ? ` for ${rk}` : ''}: ${pool.join(', ')}. Namespaced forms such as str.includes(text, "@") also work.`);
          } else if (rk && !findMethod(rk, c.property)) {
            add('error', 'invalid-receiver', `".${c.property}()" is not available on a ${rk}`, x.span, `Available on a ${rk}: ${methodsFor(rk).map((q) => q.name).join(', ')}`);
          } else {
            const cands = METHODS.filter((q) => q.name === c.property && (!rk || q.receiver === rk));
            if (cands.length && !cands.some((q) => x.args.length >= q.min && x.args.length <= q.args.length)) add('error', 'argument-count', `".${c.property}()" takes ${cands.map((q) => q.min === q.args.length ? q.min : `${q.min}-${q.args.length}`).join(' or ')} argument(s), got ${x.args.length}`, x.span);
          }
        } else if (!okFn) {
          const name = c.type === 'Identifier' ? c.name : c.type === 'Member' && c.object.type === 'Identifier' ? `${c.object.name}.${c.property}` : 'expression';
          const all = [...Object.keys(GLOBAL_FUNCTIONS), ...Object.entries(NAMESPACES).flatMap(([n, o]) => Object.keys(o).map((k) => `${n}.${k}`))];
          const s = nearest(name, all);
          add('error', 'unknown-function', `Unknown function "${name}"`, x.span, s ? `Did you mean "${s}"?` : 'Only built-in functions can be called (see docs/functions).');
        }
      }
      switch (x.type) {
        case 'Member': w(x.object); break;
        case 'Index': w(x.object); w(x.index); break;
        case 'Call': x.args.forEach(w); if (x.callee.type === 'Member') w(x.callee.object); break;
        case 'Unary': w(x.arg); break;
        case 'Binary': w(x.left); w(x.right); break;
        case 'Conditional': w(x.test); w(x.then); w(x.else); break;
        case 'Array': x.items.forEach(w); break;
        case 'Object': x.entries.forEach((en) => w(en.value)); break;
        case 'Assign': w(x.target); w(x.value); break;
        default: break;
      }
    };
    w(e);
  };
  const undefinedVar = (name: string, span: Span, scope: Set<string>, inExpr = false) => {
    if (isColorWord(name)) return;
    const s = nearest(name, [...scope, ...globals]);
    add('error', 'undefined-variable', `Undefined variable "${name}"`, span, s ? `Did you mean "${s}"?` : HYPHEN_WORDS.has(name) ? 'A hyphen is subtraction, so a value like space-between is read as two variables. Use the documented value without the prefix (justify=between) or quote it.' : /^[A-Z]/.test(name) ? `Not a variable. A component declared with @component is called directly: @${name}(…).` : inExpr ? `Inside expressions, quote literal text ("${name}"); bare words are read as variables.` : undefined);
  };
  // Parameters passed by reference inside the component currently being walked.
  let refKinds = new Map<string, 'binding' | 'action'>();
  const isPath = (x: Expr): boolean => { let r: Expr = x; while (r.type === 'Member' || r.type === 'Index') r = r.object; return r.type === 'Identifier'; };
  const pathRoot = (x: Expr): string | undefined => { let r: Expr = x; while (r.type === 'Member' || r.type === 'Index') r = r.object; return r.type === 'Identifier' ? r.name : undefined; };
  const checkRefs = (e: Expr, action: boolean) => {
    const w = (x: Expr, atAction: boolean): void => {
      switch (x.type) {
        case 'Identifier': if (refKinds.get(x.name) === 'action' && !atAction) add('error', 'action-as-value', `"${x.name}" is an action parameter: use it only as an action (click=${x.name})`, x.span); break;
        case 'Array': x.items.forEach((i) => w(i, atAction)); break;
        case 'Conditional': w(x.test, false); w(x.then, atAction); w(x.else, atAction); break;
        case 'Member': w(x.object, false); break;
        case 'Index': w(x.object, false); w(x.index, false); break;
        case 'Call': x.args.forEach((a) => w(a, false)); break;
        case 'Unary': w(x.arg, false); break;
        case 'Binary': w(x.left, false); w(x.right, false); break;
        case 'Object': x.entries.forEach((en) => w(en.value, false)); break;
        case 'Assign': w(x.target, true); w(x.value, false); break;
        default: break;
      }
    };
    w(e, action);
  };
  const checkExpr = (e: Expr, scope: Set<string>, opts: { bareOk?: boolean; action?: boolean } = {}) => {
    checkRefs(e, !!opts.action);
    if (opts.bareOk && e.type === 'Identifier' && !scope.has(e.name) && !GLOBAL_NAMES.has(e.name)) return;
    freeVars(e, new Set([...scope, ...GLOBAL_NAMES, ...(opts.action ? ['emit', 'event'] : [])]), (n, sp) => undefinedVar(n, sp, scope, e.type !== 'Identifier'));
    checkCalls(e, opts.action);
    typeCheck(e);
    // Silent trap (2.7.4.1): `{{ x }}` inside a string ARGUMENT is not interpolated and renders literally. Say so, with the equivalent expression.
    const lit = (x: Expr): void => {
      switch (x.type) {
        case 'Literal': { if (typeof x.value === 'string') { const m = /\{\{\s*([^{}]+?)\s*\}\}/.exec(x.value); if (m) { const parts = x.value.split(/\{\{\s*[^{}]+?\s*\}\}/); const ex = (m[1] ?? '').trim(); add('warning', 'interpolation-in-string', `"{{ ${ex} }}" inside a string argument is not interpolated: it renders literally`, x.span, parts.length === 2 ? `Concatenate instead: ${JSON.stringify(parts[0])} + ${ex}${parts[1] ? ' + ' + JSON.stringify(parts[1]) : ''}. {{ }} only works in Markdown text lines.` : 'Concatenate with +. {{ }} only works in Markdown text lines.'); } } break; }
        case 'Binary': lit(x.left); lit(x.right); break;
        case 'Conditional': lit(x.test); lit(x.then); lit(x.else); break;
        case 'Call': x.args.forEach(lit); break;
        case 'Array': x.items.forEach(lit); break;
        case 'Object': x.entries.forEach((en) => lit(en.value)); break;
        case 'Unary': lit(x.arg); break;
        default: break;
      }
    };
    lit(e);
    const checkAssign = (x: Expr): void => {
      if (x.type === 'Assign') {
        let root: Expr = x.target;
        while (root.type === 'Member' || root.type === 'Index') root = root.object;
        if (!opts.action) add('error', 'assign-not-allowed', 'Assignments are only allowed in event handlers (click=..., change=...)', x.span);
        else if (root.type === 'Identifier' && refKinds.get(root.name) === 'action') add('error', 'assign-not-state', `"${root.name}" is an action parameter and cannot be assigned`, x.span);
        else if (root.type === 'Identifier' && refKinds.get(root.name) !== 'binding' && !states.has(root.name)) add('error', 'assign-not-state', `Cannot assign to "${root.name}": only @state variables are writable`, x.span);
      } else if (x.type === 'Array') x.items.forEach(checkAssign);
      else if (x.type === 'Conditional') { checkAssign(x.then); checkAssign(x.else); }
    };
    if (opts.action) checkAssign(e);
    else (function find(x: Expr): void {
      if (x.type === 'Assign') checkAssign(x);
      else if (x.type === 'Binary') { find(x.left); find(x.right); }
      else if (x.type === 'Conditional') { find(x.test); find(x.then); find(x.else); }
      else if (x.type === 'Array') x.items.forEach(find);
    })(e);
  };

  // computed dependency cycles
  const deps = new Map<string, Set<string>>();
  for (const [name, expr] of computeds) {
    const d = new Set<string>();
    freeVars(expr, new Set([...GLOBAL_NAMES, ...states]), (n) => { if (computeds.has(n)) d.add(n); });
    deps.set(name, d);
  }
  const reported = new Set<string>();
  const visit = (n: string, stack: string[]) => {
    if (stack.includes(n)) {
      const cyc = [...stack.slice(stack.indexOf(n)), n];
      const key = [...new Set(cyc)].sort().join();
      if (!reported.has(key)) { reported.add(key); add('error', 'circular', `Circular reference: ${cyc.join(' → ')}`, computeds.get(n)!.span); }
      return;
    }
    deps.get(n)?.forEach((m) => visit(m, [...stack, n]));
  };
  for (const n of computeds.keys()) visit(n, []);

  // ---- tree walk ----
  let tb: Set<string> | undefined;   // breakpoints a theme of this document declares (`breakpoint.compact: 480`); host themes are checked by the resolver
  const themeBps = () => (tb ??= new Set([...JSON.stringify(doc).matchAll(/breakpoint\.([A-Za-z][A-Za-z0-9]*)/g)].map((m) => m[1]!)));
  const walk = (nodes: Node[], scope: Set<string>, top: boolean, inComponent: boolean) => {
    for (const n of nodes) {
      switch (n.type) {
        case 'Markdown': n.parts.forEach((p) => typeof p !== 'string' && checkExpr(p.expr, scope)); break;
        case 'State': case 'Computed':
          if (!has(caps, 'state')) add('warning', 'capability-denied', 'Reactive state is not supported by this client profile', n.span);
          if (!top) add('error', 'decl-not-top-level', `@${n.type.toLowerCase()} must be declared at the top level`, n.span, `Move it out of the enclosing block, to the top of the document (state is global, not scoped to a block).`);
          checkExpr(n.type === 'State' ? n.init : n.expr, n.type === 'State' ? new Set(states) : scope);
          break;
        case 'Component': {
          if (!has(caps, 'userComponents')) add('warning', 'capability-denied', 'Custom components are not supported by this client profile', n.span);
          if (!top) add('error', 'decl-not-top-level', '@component must be declared at the top level', n.span);
          const sc = new Set(n.params.map((p) => p.name));
          { const seen = new Set<string>(); for (const p of n.params) { if (seen.has(p.name)) add('error', 'duplicate-param', `Component "${n.name}" declares parameter "${p.name}" more than once`, n.span); seen.add(p.name); } }
          n.params.forEach((p) => p.default && checkExpr(p.default, sc, { action: p.type === 'action' }));
          const saved = refKinds, savedShadow = shadow;
          shadow = new Set(n.params.map((p) => p.name));
          refKinds = new Map(n.params.filter((p) => p.type === 'binding' || p.type === 'action').map((p) => [p.name, p.type as 'binding' | 'action']));
          walkLocal(n.children, new Set([...globals, ...sc]), true);
          refKinds = saved; shadow = savedShadow;
          break;
        }
        case 'If': n.branches.forEach((b) => { if (b.test) checkExpr(b.test, scope); walk(b.children, scope, false, inComponent); }); break;
        case 'For': {
          checkExpr(n.iterable, scope);
          const inner = new Set([...scope, n.item, ...(n.index ? [n.index] : [])]);
          const savedShadow = shadow;
          shadow = new Set([...shadow, n.item, ...(n.index ? [n.index] : [])]);
          if (n.key) checkExpr(n.key, inner);
          walk(n.children, inner, false, inComponent);
          shadow = savedShadow;
          break;
        }
        case 'Element': element(n, scope, inComponent); break;
      }
    }
  };
  const walkLocal = (nodes: Node[], scope: Set<string>, inComponent: boolean) => walk(nodes, scope, false, inComponent);

  let canvasDepth = 0;
  const element = (n: Extract<Node, { type: 'Element' }>, scope: Set<string>, inComponent: boolean) => {
    if (n.name === 'canvas') { canvasDepth++; try { element0(n, scope, inComponent); } finally { canvasDepth--; } } else element0(n, scope, inComponent);
  };
  const element0 = (n: Extract<Node, { type: 'Element' }>, scope: Set<string>, inComponent: boolean) => {
    const user = components.get(n.name);
    if (n.name === 'fill') { const as = n.args.find((a) => a.name === 'as')?.value; return walk(n.children, as?.type === 'Identifier' ? new Set([...scope, as.name]) : scope, false, inComponent); }   // scoped slot data variable
    if (n.name === 'slot') {
      if (!inComponent) add('error', 'slot-outside-component', '@slot can only be used inside a @component', n.span);
      return walk(n.children, scope, false, inComponent);
    }
    if (user) {
      if (n.children.some((c) => c.type !== 'Markdown' || c.raw.trim()) && !usesSlot(user.children)) add('warning', 'unused-children', `@${n.name} has no @slot: the content passed to it is never shown`, n.span);
      const pos = n.args.filter((a) => !a.name);
      if (pos.length > user.params.length) add('error', 'too-many-args', `${n.name} takes ${user.params.length} argument(s) but got ${pos.length}`, n.span);
      let ai = 0;
      n.args.forEach((a) => {
        const param = a.name ? user.params.find((p) => p.name === a.name) : user.params[ai++];
        if (a.name && !param) add('error', 'unknown-prop', `${n.name} has no parameter "${a.name}"`, a.span, dym(a.name, user.params.map((p) => p.name), ` Parameters: ${user.params.map((p) => p.name).join(', ') || '(none)'}`));
        const t = param?.type ?? 'value';
        if (t === 'binding') {
          const root = pathRoot(a.value);
          if (!isPath(a.value) || !root) add('error', 'bad-binding', `Parameter "${param!.name}" of ${n.name} is a binding: pass a @state variable or path (e.g. quantity, user.age, items[i].qty), not an expression`, a.value.span);
          else if (refKinds.get(root) !== 'binding' && !states.has(root)) add('error', 'bad-binding', `"${root}" cannot be bound: it is not a @state variable${scope.has(root) ? ' (loop variables and value parameters are read-only; bind through the list, e.g. items[i].field)' : ''}`, a.value.span);
          else checkExpr(a.value, scope);
        } else if (t === 'action') checkExpr(a.value, scope, { action: true });
        else {
          checkExpr(a.value, scope);
          const v = a.value;
          if (v.type === 'Literal' && param && v.value !== null) {
            const ok = t === 'string' ? typeof v.value === 'string' : t === 'number' ? typeof v.value === 'number' : t === 'boolean' ? typeof v.value === 'boolean' : true;
            if (!ok) add('error', 'type-mismatch', `Parameter "${param.name}" of ${n.name} expects ${t}`, v.span);
          }
        }
      });
      user.params.forEach((p, i) => {
        if (!p.default && !n.args.some((a) => (a.name ? a.name === p.name : pos.indexOf(a) === i))) add('warning', 'missing-arg', `Parameter "${p.name}" of ${n.name} is not provided`, n.span);
      });
      return walk(n.children, scope, false, inComponent);
    }
    const spec = registry.get(n.name, canvasDepth > 0 ? 'canvas' : undefined);
    if (!spec) {
      const s = nearest(n.name, [...registry.all().filter((x) => (canvasDepth > 0) === (x.category === 'Drawing' && x.name !== 'canvas')).map((x) => x.name), ...components.keys()]);   // only what is valid HERE: shapes inside @canvas, everything else outside it
      add('error', 'unknown-component', `Unknown component "@${n.name}"`, n.nameSpan, s ? `Did you mean "@${s}"?` : 'Declare it with @component or register it in the registry.');
      n.args.forEach((a) => checkExpr(a.value, scope, { bareOk: true }));
      return walk(n.children, scope, false, inComponent);
    }
    if (canvasDepth === 0 && !inComponent && spec.category === 'Drawing' && n.name !== 'canvas') add('warning', 'outside-canvas', `@${n.name} draws only inside @canvas: nothing is shown here`, n.nameSpan, 'Wrap it: @canvas(width, height) { … }, or use a flow component');
    else if (canvasDepth > 0 && spec.category !== 'Drawing' && !CANVAS_PASS.has(n.name)) add('warning', 'not-drawable-in-canvas', `@${n.name} cannot be used inside @canvas: it is not drawn (a canvas holds shapes, @text, @icon, @node, @group, @flow and @connect)`, n.nameSpan, 'Move it outside the @canvas block, or draw it with a shape');
    if (!componentAllowed(spec, caps)) add('warning', 'capability-denied', `@${n.name} is not supported by this client profile (${caps.profile}); only its content will be shown`, n.nameSpan);
    // Breakpoints are MAX-width (desktop-first): `md.cols=2` applies up to 1024 px and the unprefixed value above it. A mobile-first ladder
    // (`cols=1, md.cols=2, lg.cols=4`) therefore does the opposite of what it reads like; flag a numeric ladder that grows with the breakpoint.
    { const by = new Map<string, Map<number, number>>();
      for (const a of n.args) { const m = a.name ? /^(sm|md|lg)\.(.+)$/.exec(a.name) : null; const k = m ? m[2]! : a.name; const bound = m ? BREAKPOINTS[m[1]!]! : Infinity;
        if (!k || a.value.type !== 'Literal' || typeof a.value.value !== 'number') continue; (by.get(k) ?? by.set(k, new Map()).get(k)!).set(bound, a.value.value); }
      for (const [k, vals] of by) {
        const bs = [...vals.keys()].filter((b) => b !== Infinity).sort((x, y) => x - y); if (bs.length < 2 || !vals.has(Infinity)) continue;
        const lv = [vals.get(Infinity)!, ...bs.map((b) => vals.get(b)!)];        // as written: base, then prefixes from the smallest bound up
        if (!lv.every((v, i) => i === 0 || v > lv[i - 1]!)) continue;              // strictly rising from the base: the shape of a mobile-first ladder
        const top = bs[bs.length - 1]!, topName = Object.keys(BREAKPOINTS).find((nm) => BREAKPOINTS[nm] === top)!;
        const names = lv.length === 3 ? ['md', 'sm'] : ['lg', 'md', 'sm'];
        const fixed = [`${k}=${lv[lv.length - 1]}`, ...names.map((nm, i) => `${nm}.${k}=${lv[lv.length - 2 - i]}`)].join(', ');
        add('warning', 'breakpoint-mobile-first', `"${topName}.${k}" applies at widths up to ${top}px, not from ${top}px up: breakpoints are max-width and the unprefixed value is the widest layout (this ladder gives the largest value to the narrowest screens)`, n.nameSpan, `Write the widest value unprefixed and shrink with the prefixes, e.g. ${fixed}`);
      } }
    const pos = positionalProps(spec);
    let pi = 0;
    const given = new Set<string>();
    for (const a of n.args) {
      // responsive form `md.cols=2`: the breakpoint prefix is validated here, the property after it like any other
      const bpm = a.name ? /^([A-Za-z][A-Za-z0-9]*)\.(.+)$/.exec(a.name) : null;
      if (bpm && !Object.hasOwn(BREAKPOINTS, bpm[1]!) && !isVisualState(bpm[1]!) && !themeBps().has(bpm[1]!)) { add('error', 'unknown-breakpoint', `Unknown breakpoint "${bpm[1]}" in "${a.name}"`, a.span, dym(bpm[1]!, [...Object.keys(BREAKPOINTS), ...themeBps()], ` Breakpoints: ${[...Object.keys(BREAKPOINTS), ...themeBps()].join(', ')}`)); checkExpr(a.value, scope, { bareOk: true }); continue; }
      const aname = bpm ? bpm[2]! : a.name;
      const prop = aname ? findProp(spec, aname) : pos[pi++];
      if (bpm && prop && (prop.type === 'bind' || prop.type === 'action' || prop.name === 'id' || prop.name === 'name')) { add('error', 'responsive-unsupported', `"${prop.name}" cannot vary by breakpoint`, a.span); continue; }
      if (prop?.name === 'name' && (n.name === 'style' || n.name === 'variant' || n.name === 'theme')) { given.add('name'); continue; }
      if (a.name && !prop) {
        const near = nearest(aname!, spec.props.map((p) => p.name));
        const s = near && !FOREIGN[aname!]?.some((x) => spec.props.some((p) => p.name === x)) && !(near.length <= 2 && aname!.length >= 4) ? near : undefined;   // a known cross-vocabulary habit (bold→weight) beats an edit-distance accident (bold→bl, the left border)
        const guardTypo = !!nearest(aname!, ['disabled', 'readonly', 'loading']);
        const alt = s ? undefined : foreignAlt(aname!, spec.props.map((p) => p.name));
        const listed = spec.props.map((p) => p.name).filter((nm) => !CHART_INAPPLICABLE[n.name]?.includes(nm));   // never offer, as a fix, an option this chart kind ignores
        add(guardTypo ? 'error' : 'warning', 'unknown-prop', `@${n.name} has no property "${aname}"${guardTypo ? ' — looks like a safety flag typo; the component is disabled to be safe' : ''}`, a.span, s ? `Did you mean "${s}"?` : alt ? `@${n.name} uses ${alt} instead of "${aname}". Properties: ${listed.join(', ')}` : `Properties: ${listed.join(', ')}`);
        checkExpr(a.value, scope, { bareOk: true });
        continue;
      }
      if (prop && (prop.name === 'icon' || (n.name === 'glyph' && prop.name === 'name')) && a.value.type === 'Literal' && typeof a.value.value === 'string' && a.value.value && !ICON_NAMES.includes(a.value.value)) {
        const m = ICON_SUGGESTIONS[a.value.value.toLowerCase()] ?? nearest(a.value.value, ICON_NAMES);
        add('warning', 'unknown-icon', `Unknown icon "${a.value.value}"${m ? ` (did you mean "${m}"?)` : ''}`, a.span, `Built-in icons: ${ICON_NAMES.join(', ')}`);
      }
      if (!prop) { add('warning', 'too-many-args', `@${n.name} takes at most ${pos.length} positional argument(s)`, a.span); checkExpr(a.value, scope); continue; }
      if (!bpm && given.has(prop.name)) add('warning', 'duplicate-prop', `Property "${prop.name}" is given more than once${a.name && a.name !== prop.name ? ` ("${a.name}" is an alias of "${prop.name}")` : ''}`, a.span, 'Keep one of them');
      if (!bpm) given.add(prop.name);
      const bare = prop.type === 'string' || prop.type === 'color' || prop.type === 'enum' || prop.type === 'url' || (!!prop.universal && (prop.name === 'style' || prop.name === 'variant' || isStyleProp(prop.name)));
      if (prop.type === 'bind') {
        let root: Expr = a.value;
        while (root.type === 'Member' || root.type === 'Index') root = root.object;
        if (root.type !== 'Identifier' || (refKinds.get(root.name) !== 'binding' && !states.has(root.name))) add('error', 'bind-not-state', `bind must reference a @state variable${root.type === 'Identifier' ? ` ("${root.name}" is not one)` : ''}`, a.value.span, root.type === 'Identifier' ? (scope.has(root.name) ? `"${root.name}" is a parameter or loop variable (read-only): declare the parameter as \`${root.name}: binding\` and pass a @state variable, or bind to a top-level @state` : `Declare it at the top level: @state ${root.name} = ""`) : 'Bind to a plain @state name (or a path inside one), e.g. bind=form.email');
        else if (prop.bindsTo && a.value.type === 'Identifier' && refKinds.get(root.name) !== 'binding') {
          const init = stateInits.get(root.name);
          const lit = init && (init.type === 'Array' ? [] : init.type === 'Object' ? {} : init.type === 'Literal' ? init.value : undefined);
          const msg = lit === undefined ? null : bindMismatch(prop.bindsTo, lit);
          if (msg) add('error', 'bind-type', `@${n.name}: ${msg} ("${root.name}")`, a.value.span);
        }
        continue;
      }
      checkExpr(a.value, scope, { bareOk: bare, action: prop.type === 'action' });
      const v = a.value;
      if (v.type === 'Identifier' && scope.has(v.name)) {   // a bare word that is both a closed-set keyword and a variable in scope: what wins differs by path, so each message says which one (resolve.ts; ADR-2.7-02 + addendum 2.7.6.3.3.2). Values never change here.
        const fixLit = `Write ${prop.name}="${v.name}" to say it is the keyword`, fixVar = `${prop.name}=${v.name} + "" to use the variable's value`;
        if (prop.type === 'enum' && prop.name === 'variant' && prop.values?.includes(v.name))
          add('info', 'enum-collision', `"${v.name}" is a built-in variant and also a variable in scope: if the variable holds a built-in variant name the built-in "${v.name}" is used, if it holds a custom @variant name the variable is used`, v.span, `${fixLit}, or ${fixVar} (or rename the variable)`);
        else if (prop.type === 'enum' && prop.name !== 'variant' && prop.values?.includes(v.name))
          add('info', 'enum-collision', `"${v.name}" is a declared value of ${prop.name}, so it is read as the literal "${v.name}", not as the variable "${v.name}" that is also in scope`, v.span, `Write ${prop.name}="${v.name}" to say it is the literal, or ${fixVar} (or rename the variable)`);
        else if (prop.universal && styleProp(prop.name)?.type === 'enum' && styleProp(prop.name)?.values?.includes(v.name))
          add('info', 'enum-collision', `"${v.name}" is a keyword of ${prop.name} and also a variable in scope: the variable's value is used here, not the keyword "${v.name}"`, v.span, `${fixLit}, or rename the variable (${prop.name}=${v.name} already reads the variable)`);
      }
      if (v.type !== 'Literal' && !(v.type === 'Identifier' && bare && !scope.has(v.name))) {
        const want: T = prop.type === 'number' ? 'number' : prop.type === 'array' ? 'list' : 'any';
        const t = want === 'any' ? 'any' : inferType(v, env);
        if (want !== 'any' && t !== 'any' && t !== 'null' && !compatible(want, t, v)) add('warning', 'type-mismatch', `"${prop.name}" of @${n.name} expects ${prop.type === 'array' ? 'a list' : 'a number'} but this expression is ${t === 'list' ? 'a list' : `a ${t}`}`, v.span);
      }
      if (v.type === 'Literal' || (v.type === 'Identifier' && bare && !scope.has(v.name))) {
        const lit = v.type === 'Literal' ? v.value : v.name;
        // A quoted number / boolean that reads back as exactly that value is coerced by the schema (style properties already do): a warning with the bare form, not an error.
        const quoted = v.type === 'Literal' && typeof lit === 'string';
        if (prop.type === 'number' && typeof lit !== 'number') { if (quoted && /^-?(\d+\.?\d*|\.\d+)$/.test(lit.trim())) add('warning', 'quoted-scalar', `"${prop.name}" is a number: it is read as ${Number(lit)}, but write ${Number(lit)} without quotes`, v.span, `${prop.name}=${Number(lit)}`); else add('error', 'type-mismatch', `${a.name && a.name !== prop.name ? `"${a.name}" (alias of "${prop.name}")` : `"${prop.name}"`} expects a number`, v.span, typeof lit === 'string' ? `Give a number of pixels, e.g. ${prop.name}=${prop.default ?? 100}; "${lit.slice(0, 20)}" is not a number${prop.name === 'width' || prop.name === 'height' ? ' (a canvas has a fixed numeric size: it cannot be "full")' : ''}` : `Write a plain number, e.g. ${prop.name}=${prop.default ?? 100}`); }
        if (prop.type === 'boolean' && typeof lit !== 'boolean') { if (quoted && (lit === 'true' || lit === 'false')) add('warning', 'quoted-scalar', `"${prop.name}" is true/false: it is read as ${lit}, but write ${lit} without quotes`, v.span, `${prop.name}=${lit}`); else add('error', 'type-mismatch', `"${prop.name}" expects true or false`, v.span); }
        if (prop.type === 'enum' && prop.name !== 'variant' && !prop.values!.includes(String(lit))) add('error', 'invalid-value', `"${prop.name}" must be one of: ${prop.values!.join(', ')}`, v.span, dym(String(lit), prop.values!) ?? altEnumProp(spec, prop.name, String(lit)));
        if (prop.type === 'color' && sanitizeColor(lit) === null) add('error', 'invalid-color', `"${String(lit)}" is not a valid color`, v.span);
      }
    }
    for (const p of spec.props) if (p.required && !given.has(p.name)) add('error', 'missing-prop', `@${n.name} requires "${p.name}"`, n.span);
    if (n.name === 'form') {
      // @form authoring traps that used to fail silently (2.7.6.2.5): labels of buttons that are never rendered, a nested form, and `required` that marks but never gates
      for (const [label, action] of [['submitText', 'submit'], ['resetText', 'reset']] as const) if (given.has(label) && !given.has(action)) add('warning', 'form-no-action', `@form "${label}" has no effect: the ${action} button exists only when "${action}" is set`, n.span, `${action === 'submit' ? 'Add submit=<action> (e.g. submit=n++)' : 'Add reset=[...] (e.g. reset=[draft = ""])'} or remove ${label}`);
      for (const k of ['valid', 'loading'] as const) if (given.has(k) && !given.has('submit')) add('info', 'form-no-action', `@form "${k}" only gates "submit", which is not set`, n.span);
      let hasRequired = false;
      const scanForm = (ns: Node[]): void => ns.forEach((c) => {
        if (c.type === 'Element') {
          if (c.name === 'form') add('warning', 'nested-form', '@form inside another @form is rendered as a group with its own submit/reset (Enter and its buttons run only the innermost form); HTML does not allow nested forms', c.nameSpan, 'Prefer one @form around all fields, or a plain @column for a purely visual group');
          else { if (c.args.some((a) => a.name === 'required')) hasRequired = true; scanForm(c.children); }
        } else if (c.type === 'For' || c.type === 'Component') scanForm(c.children);
        else if (c.type === 'If') c.branches.forEach((br) => scanForm(br.children));
      });
      scanForm(n.children);
      if (hasRequired && !given.has('valid') && given.has('submit')) add('info', 'required-not-enforced', '"required" only marks a field (asterisk, aria-required): it does not block submission', n.span, 'Gate the form with valid=len(field) > 0 (or valid=a && b)');
    }
    if (spec.allowChildren) for (const c of n.children) if (c.type === 'Element' && !spec.allowChildren.includes(c.name) && c.name !== 'emit') add('warning', 'invalid-child', `@${c.name} is not allowed inside @${n.name} (expected: ${spec.allowChildren.map((x) => '@' + x).join(', ')})`, c.nameSpan, `Wrap it in one of the allowed parents (${spec.allowChildren.slice(0, 4).map((x) => '@' + x).join(', ')}), or move it outside @${n.name}${STYLE_ONLY.has(c.name) ? `; @${c.name} is a top-level declaration, not a child of @${n.name}` : ''}`);
    if (n.name === 'button' || n.name === 'link' || n.name === 'navitem' || n.name === 'item' || (n.name === 'chip' && n.args.some((a) => a.name === 'click' || a.name === 'bind' || a.name === 'remove'))) {
      // an interactive control inside another one has undefined behaviour (which handler runs? which element takes focus?) and is invalid HTML
      const INTERACTIVE = new Set(['button', 'link', 'input', 'select', 'checkbox', 'switch', 'textarea', 'slider', 'radio', 'combobox', 'tabs', 'toggle', 'iconbutton', 'dropdown', 'split', 'navitem']);
      const scanKids = (ns: Node[]): void => ns.forEach((c) => {
        if (c.type === 'Element') { if (INTERACTIVE.has(c.name)) add('error', 'nested-interactive', `@${c.name} cannot be placed inside @${n.name}: interactive controls must not be nested`, c.nameSpan); else scanKids(c.children); }
        else if (c.type === 'For' || c.type === 'Component') scanKids(c.children);
        else if (c.type === 'If') c.branches.forEach((br) => scanKids(br.children));
      });
      scanKids(n.children);
    }
    if (spec.body === 'none' && n.children.length) add('warning', 'unexpected-body', `@${n.name} does not take a block body`, n.span);
    if (!isMotionTimeline(n) && (spec.body === 'pairs' || spec.body === 'rows' || spec.body === 'lines' || spec.body === 'config')) {
      // Data bodies are text lines; @for / @if may generate them, components may not.
      const scan = (ns: Node[]): void => ns.forEach((c) => {
        if (c.type === 'Element' && (n.name === 'table' || n.name === 'list') && spec.allowChildren?.includes(c.name)) return;
        if (c.type === 'Element') add('error', 'invalid-child', `@${c.name} cannot be used inside the data body of @${n.name} (only text lines, @for and @if)`, c.nameSpan);
        else if (c.type === 'For') scan(c.children);
        else if (c.type === 'If') c.branches.forEach((b) => scan(b.children));
      });
      scan(n.children);
    }
    walk(n.children, scope, false, inComponent);
  };

  walk(doc.children, globals, true, false);
  return out;
}
