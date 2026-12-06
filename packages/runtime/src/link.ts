import type { Capabilities, Diagnostic, Document, ElementNode, Expr, Node, Span } from '@nextmd/core';
import { has } from '@nextmd/core';

/**
 * Module linker. Virtual modules (`@module`) and physical files (bundled as modules) share one model:
 * the linker rewrites a multi-module document into a flat document with qualified component names (`mod.Name`)
 * and mangled state names (`mod__name`), detecting unknown/cyclic/unexported references on the way.
 */
type CompNode = Extract<Node, { type: 'Component' }>;
interface Mod {
  name: string; node: ElementNode; comps: Map<string, CompNode>; vars: Map<string, Extract<Node, { type: 'State' | 'Computed' }>>;
  exports: Set<string> | null; uses: Use[]; content: Node[];
}
interface Use { path: string; item?: string; span: Span }
interface Bind { kind: 'component' | 'var'; target: string }
type Env = Map<string, Bind>;

const SPECIAL = new Set(['module', 'main', 'use', 'render', 'export']);
const mangle = (mod: string, name: string) => `${mod.replace(/\./g, '_')}__${name}`;

export function pathOf(e: Expr): string[] | null {
  if (e.type === 'Identifier') return [e.name];
  if (e.type === 'Member' && !e.optional) { const p = pathOf(e.object); return p ? [...p, e.property] : null; }
  return null;
}

export function link(doc: Document, caps: Capabilities): { document: Document; diagnostics: Diagnostic[] } {
  const diags: Diagnostic[] = [];
  const err = (code: string, message: string, span: Span, hint?: string, severity: Diagnostic['severity'] = 'error') => diags.push({ severity, code, message, span, hint, phase: 'semantic' });
  const top = doc.children;
  if (!top.some((n) => n.type === 'Element' && SPECIAL.has(n.name))) return { document: doc, diagnostics: diags };

  if (!has(caps, 'modules')) {
    err('capability-denied', 'Modules are not supported by this client; only @main and top-level content are rendered', top.find((n) => n.type === 'Element' && SPECIAL.has(n.name))!.span, undefined, 'warning');
    const flat = top.flatMap((n) => (n.type === 'Element' && n.name === 'main' ? n.children : n.type === 'Element' && SPECIAL.has(n.name) ? [] : [n]));
    return { document: { ...doc, children: flat }, diagnostics: diags };
  }

  // ---------- collect modules ----------
  const mods = new Map<string, Mod>();
  const useOf = (n: ElementNode): Use | null => {
    const a = n.args[0]; const p = a && pathOf(a.value);
    return p ? { path: p.join('.'), span: n.span } : (err('bad-use', `@${n.name} expects a module path (e.g. @${n.name} components.Metric). A component declared in this document is called directly: @Name(…)`, n.span, 'Call a component declared in this document directly: @Name(args), without @use'), null);
  };
  for (const n of top) {
    if (n.type !== 'Element' || n.name !== 'module') continue;
    const p = n.args[0] && pathOf(n.args[0].value);
    if (!p) { err('bad-module', '@module expects a name (e.g. @module dashboard)', n.span); continue; }
    const name = p.join('.');
    if (mods.has(name)) { err('duplicate-module', `Module "${name}" is already declared`, n.span); continue; }
    const m: Mod = { name, node: n, comps: new Map(), vars: new Map(), exports: null, uses: [], content: [] };
    for (const c of n.children) {
      if (c.type === 'Component') m.comps.set(c.name, c);
      else if (c.type === 'State' || c.type === 'Computed') m.vars.set(c.name, c);
      else if (c.type === 'Element' && c.name === 'use') { const u = useOf(c); if (u) m.uses.push(u); }
      else if (c.type === 'Element' && c.name === 'export') (m.exports ??= new Set()), c.args.forEach((a) => { const q = pathOf(a.value); if (q?.length === 1) m.exports!.add(q[0]!); else err('bad-export', '@export expects plain names', c.span); });
      else if (c.type === 'Element' && c.name === 'module') err('nested-module', 'Modules cannot be nested; declare them at the top level', c.span);
      else m.content.push(c);
    }
    mods.set(name, m);
  }
  for (const m of mods.values()) if (m.exports) for (const e of m.exports) if (!m.comps.has(e) && !m.vars.has(e)) err('unknown-export', `Module "${m.name}" exports "${e}" but does not declare it`, m.node.span);

  const exported = (m: Mod): string[] => (m.exports ? [...m.exports].filter((e) => m.comps.has(e) || m.vars.has(e)) : [...m.comps.keys(), ...m.vars.keys()]);
  const isExported = (m: Mod, name: string) => exported(m).includes(name);
  /** Longest module-name prefix of a dotted path; rest = remaining segments. */
  const split = (path: string): { mod: Mod; rest: string[] } | null => {
    const segs = path.split('.');
    for (let k = segs.length; k >= 1; k--) { const m = mods.get(segs.slice(0, k).join('.')); if (m) return { mod: m, rest: segs.slice(k) }; }
    return null;
  };

  // ---------- environments ----------
  const envs = new Map<string, Env>();
  const visiting: string[] = [];
  const envFor = (m: Mod): Env => {
    const hit = envs.get(m.name); if (hit) return hit;
    visiting.push(m.name);
    const env: Env = new Map();
    applyUses(env, m.uses);
    for (const c of m.comps.keys()) env.set(c, { kind: 'component', target: `${m.name}.${c}` });
    for (const v of m.vars.keys()) env.set(v, { kind: 'var', target: mangle(m.name, v) });
    visiting.pop();
    envs.set(m.name, env);
    return env;
  };
  function applyUses(env: Env, uses: Use[]) {
    for (const u of uses) {
      const s = split(u.path);
      if (!s || s.rest.length > 1) { err('unknown-module', `Unknown module "${u.path}"`, u.span, [...mods.keys()].length ? `Modules: ${[...mods.keys()].join(', ')}` : 'Declare it with @module'); continue; }
      if (visiting.includes(s.mod.name)) { err('module-cycle', `Circular module dependency: ${[...visiting.slice(visiting.indexOf(s.mod.name)), s.mod.name].join(' → ')}`, u.span); continue; }
      const target = envFor(s.mod);
      const names = s.rest.length ? [s.rest[0]!] : exported(s.mod);
      for (const nme of names) {
        if (!isExported(s.mod, nme)) { err('not-exported', `"${nme}" is not exported by module "${s.mod.name}"`, u.span, `Exports: ${exported(s.mod).join(', ') || '(none)'}`); continue; }
        const b = target.get(nme); if (b && !env.has(nme)) env.set(nme, b);
      }
    }
  }

  // ---------- rewriting ----------
  const rx = (e: Expr, env: Env, sh: Set<string>): Expr => {
    switch (e.type) {
      case 'Identifier': { const b = !sh.has(e.name) ? env.get(e.name) : undefined; return b?.kind === 'var' ? { ...e, name: b.target } : e; }
      case 'Member': {
        const p = pathOf(e);
        if (p && !sh.has(p[0]!) && env.get(p[0]!)?.kind !== 'var') {
          const s = split(p.slice(0, -1).join('.'));
          if (s && !s.rest.length) {
            const nme = p[p.length - 1]!;
            if (s.mod.vars.has(nme)) { if (isExported(s.mod, nme)) return { type: 'Identifier', name: mangle(s.mod.name, nme), span: e.span }; err('not-exported', `"${nme}" is not exported by module "${s.mod.name}"`, e.span); }
          }
        }
        return { ...e, object: rx(e.object, env, sh) };
      }
      case 'Index': return { ...e, object: rx(e.object, env, sh), index: rx(e.index, env, sh) };
      case 'Call': return { ...e, callee: rx(e.callee, env, sh), args: e.args.map((a) => rx(a, env, sh)) };
      case 'Unary': return { ...e, arg: rx(e.arg, env, sh) };
      case 'Binary': return { ...e, left: rx(e.left, env, sh), right: rx(e.right, env, sh) };
      case 'Conditional': return { ...e, test: rx(e.test, env, sh), then: rx(e.then, env, sh), else: rx(e.else, env, sh) };
      case 'Array': return { ...e, items: e.items.map((a) => rx(a, env, sh)) };
      case 'Object': return { ...e, entries: e.entries.map((en) => ({ key: en.key, value: rx(en.value, env, sh) })) };
      case 'Assign': return { ...e, target: rx(e.target, env, sh), value: rx(e.value, env, sh) };
      default: return e;
    }
  };
  const compName = (name: string, env: Env, span: Span): string => {
    const b = env.get(name);
    if (b?.kind === 'component') return b.target;
    if (name.includes('.')) {
      const s = split(name);
      if (s && s.rest.length === 1 && s.mod.comps.has(s.rest[0]!)) {
        if (isExported(s.mod, s.rest[0]!)) return `${s.mod.name}.${s.rest[0]}`;
        err('not-exported', `"${s.rest[0]}" is not exported by module "${s.mod.name}"`, span);
      }
    }
    return name;
  };
  const rw = (nodes: Node[], env: Env, sh: Set<string>): Node[] => nodes.map((n): Node => {
    switch (n.type) {
      case 'Element': return { ...n, name: compName(n.name, env, n.nameSpan), args: n.args.map((a) => ({ ...a, value: rx(a.value, env, sh) })), children: rw(n.children, env, sh) };
      case 'Markdown': return n.parts.some((p) => typeof p !== 'string') ? { ...n, parts: n.parts.map((p) => (typeof p === 'string' ? p : { expr: rx(p.expr, env, sh) })) } : n;
      case 'If': return { ...n, branches: n.branches.map((b) => ({ ...b, test: b.test && rx(b.test, env, sh), children: rw(b.children, env, sh) })) };
      case 'For': { const inner = new Set([...sh, n.item, ...(n.index ? [n.index] : [])]); return { ...n, iterable: rx(n.iterable, env, sh), key: n.key && rx(n.key, env, inner), children: rw(n.children, env, inner) }; }
      case 'State': return { ...n, init: rx(n.init, env, sh) };
      case 'Computed': return { ...n, expr: rx(n.expr, env, sh) };
      case 'Component': { const inner = new Set([...sh, ...n.params.map((p) => p.name)]); return { ...n, params: n.params.map((p) => ({ ...p, default: p.default && rx(p.default, env, inner) })), children: rw(n.children, env, inner) }; }
    }
  });

  // ---------- assembly ----------
  const out: Node[] = [];
  for (const m of mods.values()) {
    const env = envFor(m);
    for (const [name, c] of m.comps) out.push(...rw([{ ...c, name: `${m.name}.${name}` }], env, new Set()));
    for (const [name, v] of m.vars) out.push(...rw([{ ...v, name: mangle(m.name, name) }], env, new Set()));
  }
  const themesOf = (m: Mod, env: Env) => rw(m.content.filter((c) => c.type === 'Element' && c.name === 'theme'), env, new Set());
  const rootEnv: Env = new Map();
  const rootUses: Use[] = [];
  const collectUses = (nodes: Node[]) => nodes.forEach((n) => { if (n.type === 'Element' && n.name === 'use') { const u = useOf(n); if (u) rootUses.push(u); } else if (n.type === 'Element' && n.name === 'main') collectUses(n.children); });
  collectUses(top);
  applyUses(rootEnv, rootUses);

  const renderStack: string[] = [];
  const emitModule = (m: Mod, span: Span): Node[] => {
    if (renderStack.includes(m.name)) { err('module-cycle', `Circular @render: ${[...renderStack, m.name].join(' → ')}`, span); return []; }
    renderStack.push(m.name);
    const env = envFor(m);
    const themes: Node[] = [];
    for (const u of m.uses) { const s = split(u.path); if (s) themes.push(...themesOf(s.mod, envFor(s.mod))); }
    const content: Node[] = [];
    for (const c of m.content) {
      if (c.type === 'Element' && c.name === 'theme') continue;
      if (c.type === 'Element' && c.name === 'render') {
        const p = c.args[0] && pathOf(c.args[0].value); const s = p && split(p.join('.'));
        if (!s || s.rest.length) err('unknown-module', `@render expects a module name`, c.span); else content.push(...emitModule(s.mod, c.span));
      } else content.push(...rw([c], env, new Set()));
    }
    renderStack.pop();
    return [...themes, ...themesOf(m, env), ...content];
  };
  const walk = (nodes: Node[]) => {
    for (const n of nodes) {
      if (n.type === 'Element' && n.name === 'module') continue;
      if (n.type === 'Element' && n.name === 'main') { walk(n.children); continue; }
      if (n.type === 'Element' && n.name === 'export') { err('bad-export', '@export is only valid inside a @module', n.span); continue; }
      if (n.type === 'Element' && n.name === 'use') {
        const u = useOf(n); const s = u && split(u.path);
        if (s && s.rest.length <= 1) out.push(...themesOf(s.mod, envFor(s.mod)));
        continue;
      }
      if (n.type === 'Element' && n.name === 'render') {
        const p = n.args[0] && pathOf(n.args[0].value); const s = p && split(p.join('.'));
        if (!s || s.rest.length) err('unknown-module', `@render expects a module name${p ? ` ("${p.join('.')}" is not a module)` : ''}`, n.span, mods.size ? `Modules: ${[...mods.keys()].join(', ')}` : undefined);
        else out.push(...emitModule(s.mod, n.span));
        continue;
      }
      out.push(...rw([n], rootEnv, new Set()));
    }
  };
  walk(top);
  return { document: { ...doc, children: out }, diagnostics: diags };
}
