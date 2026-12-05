import type { Document, ElementNode, Expr, Node, PermissionId, Registry, Span } from '@nextmd/core';
import { findProp, isPermissionId, PERMISSION_INFO, positionalProps } from '@nextmd/core';

/**
 * Static capability analysis: which permissions a document would need, found by walking EVERY branch of the AST (`@if` branches that are
 * not rendered, `@for` bodies, user-component definitions, Markdown images, action/bind arguments).
 *
 * This informs the host's UI and decides which grants survive a patch. It is NOT an enforcement mechanism: every operation is checked again
 * at runtime by the gate, and operations whose target cannot be known statically (`emit(nameExpr)`, `src=expr`) are reported as `dynamic`.
 */
export interface Requirement { permission: PermissionId; /** event name, URL/origin, … ('*' = unknown until runtime) */ key: string; dynamic: boolean; optional: boolean; why: string; span: Span }
export interface DeclaredPermission { permission: PermissionId | string; known: boolean; values: string[]; note?: string; span: Span }
export interface Analysis {
  declared: DeclaredPermission[];
  requirements: Requirement[];
  /** permission → requirement keys (`permission:key`) */
  keys: Record<string, string[]>;
  /** permissions with at least one requirement that can only be decided at runtime */
  dynamic: Set<PermissionId>;
  /** used but not declared (only meaningful when the document declares something) */
  undeclared: PermissionId[];
  /** declared but not used by anything found */
  unused: string[];
  diagnostics: { severity: 'info' | 'warning'; code: string; message: string; span: Span }[];
}

const LINE_NOTE = /\s+--\s+(.*)$/;
const URLISH = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const IMG = /!\[[^\]]*\]\(\s*<?([^)\s>]+)/g;
const ANIM_PROPS = new Set(['animate', 'transition', 'animation']);
const ANIM_ELEMS = new Set(['animation', 'keyframe', 'animate']);
const TIMER_ELEMS = new Set(['timer']);
const OVERLAYS = new Set(['modal', 'drawer']);

const originOf = (u: string) => { const m = /^(https?:\/\/[^/?#]+)/i.exec(u); return m ? m[1]!.toLowerCase() : u; };

export function analyze(doc: Document, registry: Registry): Analysis {
  const reqs: Requirement[] = [];
  const declared: DeclaredPermission[] = [];
  const diagnostics: Analysis['diagnostics'] = [];
  const seen = new Set<string>();
  const add = (permission: PermissionId, key: string, why: string, span: Span, o: { dynamic?: boolean; optional?: boolean } = {}) => {
    const id = `${permission}:${key}:${o.dynamic ? 'd' : 's'}`;
    if (seen.has(id)) return; seen.add(id);
    reqs.push({ permission, key, dynamic: !!o.dynamic, optional: !!o.optional, why, span });
  };
  const components = new Map<string, Extract<Node, { type: 'Component' }>>();
  for (const n of doc.children) if (n.type === 'Component') components.set(n.name, n);

  // ---------------------------------------------------------------- expressions
  const expr = (x: Expr, action: boolean): void => {
    switch (x.type) {
      case 'Assign': add('state.write', rootOf(x.target), 'assigns state', x.span); expr(x.value, false); expr(x.target, false); break;
      case 'Call': {
        if (x.callee.type === 'Identifier' && x.callee.name === 'emit') {
          const a0 = x.args[0];
          if (a0 && a0.type === 'Literal' && typeof a0.value === 'string') add('events.external', a0.value, `emits "${a0.value}"`, x.span);
          else add('events.external', '*', 'emits an event whose name is computed', x.span, { dynamic: true });
        }
        expr(x.callee, false); x.args.forEach((a) => expr(a, false)); break;
      }
      case 'Member': expr(x.object, false); break;
      case 'Index': expr(x.object, false); expr(x.index, false); break;
      case 'Unary': expr(x.arg, false); break;
      case 'Binary': expr(x.left, false); expr(x.right, false); break;
      case 'Conditional': expr(x.test, false); expr(x.then, action); expr(x.else, action); break;
      case 'Array': x.items.forEach((i) => expr(i, action)); break;
      case 'Object': x.entries.forEach((e) => expr(e.value, false)); break;
      default: break;
    }
    if (action || x.type === 'Assign' || containsEmit(x)) add('events.local', 'action', 'runs a local action', x.span);
  };

  const url = (x: Expr, span: Span, kind: string) => {
    if (x.type === 'Literal' && typeof x.value === 'string') {
      const u = x.value.trim();
      if (/^https?:\/\//i.test(u)) add('resources.external', originOf(u), `${kind} loads ${originOf(u)}`, span);
      else if (/^(attachment|asset):/i.test(u)) add('resources.attachment', u, `${kind} loads ${u}`, span);
      else if (URLISH.test(u) || u.startsWith('//')) add('resources.external', originOf(u), `${kind} loads ${u.slice(0, 40)}`, span);
    } else { add('resources.external', '*', `${kind} source is computed`, span, { dynamic: true }); add('resources.attachment', '*', `${kind} source is computed`, span, { dynamic: true }); }
  };

  // ---------------------------------------------------------------- nodes
  const nodes = (list: Node[], top: boolean): void => { for (const n of list) node(n, top); };
  const node = (n: Node, top: boolean): void => {
    switch (n.type) {
      case 'Markdown':
        for (const p of n.parts) if (typeof p !== 'string') expr(p.expr, false);
        for (const m of n.raw.matchAll(IMG)) { const u = m[1]!; if (/^https?:\/\//i.test(u)) add('resources.external', originOf(u), `image loads ${originOf(u)}`, n.span); else if (/^(attachment|asset):/i.test(u)) add('resources.attachment', u, `image loads ${u}`, n.span); }
        break;
      case 'If': for (const b of n.branches) { if (b.test) expr(b.test, false); nodes(b.children, false); } break;      // every branch, rendered or not
      case 'For': expr(n.iterable, false); if (n.key) expr(n.key, false); nodes(n.children, false); break;
      case 'State': expr(n.init, false); break;
      case 'Computed': expr(n.expr, false); break;
      case 'Component': for (const p of n.params) if (p.default) expr(p.default, false); nodes(n.children, false); break;
      case 'Element': element(n, top); break;
    }
  };
  let canvasDepth = 0;
  const element = (n: ElementNode, top: boolean): void => {
    if (n.name === 'canvas') { canvasDepth++; try { element0(n, top); } finally { canvasDepth--; } } else element0(n, top);
  };
  const element0 = (n: ElementNode, top: boolean): void => {
    if (n.name === 'permissions') {
      if (!top) diagnostics.push({ severity: 'warning', code: 'permissions-misplaced', message: '@permissions only counts at the top level of the document (ignored here)', span: n.span });
      else declare(n);
      return;
    }
    const spec = registry.get(n.name, canvasDepth > 0 ? 'canvas' : undefined);
    const comp = components.get(n.name);
    const pos = spec ? positionalProps(spec) : [];
    let pi = 0;
    for (const a of n.args) {
      const ps = spec ? (a.name ? findProp(spec, a.name) : pos[pi++]) : undefined;
      const cparam = comp ? (a.name ? comp.params.find((p) => p.name === a.name) : comp.params[pi++]) : undefined;
      const isAction = ps?.type === 'action' || cparam?.type === 'action';
      expr(a.value, isAction);
      if (ps?.type === 'bind' || cparam?.type === 'binding') add('state.write', rootOf(a.value), `${n.name} writes state through a binding`, a.span);
      if (ps?.type === 'url') url(a.value, a.span, `@${n.name}`);
      if (a.name && ANIM_PROPS.has(a.name)) add('animation', `${n.name}.${a.name}`, `${n.name} animates`, a.span);
    }
    if (n.name === 'video' || n.name === 'audio') add('media.play', n.name, `${n.name} playback`, n.span);
    if (OVERLAYS.has(n.name)) add('overlay.viewport', n.name, `${n.name} may ask to cover the whole viewport`, n.span, { optional: true });
    if (ANIM_ELEMS.has(n.name)) add('animation', n.name, `@${n.name}`, n.span);
    if (TIMER_ELEMS.has(n.name)) add('timer', n.name, `@${n.name}`, n.span);
    // `@emit(...)` children are the element's click action
    if (n.children.some((c) => c.type === 'Element' && c.name === 'emit')) add('events.local', 'action', 'runs a local action', n.span);
    nodes(n.children, false);
  };

  // ---------------------------------------------------------------- @permissions declaration (request only; never a grant)
  const declare = (n: ElementNode) => {
    for (const c of n.children) {
      if (c.type !== 'Markdown') continue;
      for (const raw of c.raw.split('\n')) {
        let line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        let note: string | undefined;
        const nm = LINE_NOTE.exec(line);
        if (nm) { note = nm[1]!.slice(0, 200); line = line.slice(0, nm.index).trim(); }
        const colon = line.indexOf(':');
        const name = (colon < 0 ? line : line.slice(0, colon)).trim();
        const values = colon < 0 ? [] : line.slice(colon + 1).split(',').map((v) => v.trim().replace(/^["']|["']$/g, '')).filter(Boolean).slice(0, 50);
        const known = isPermissionId(name);
        declared.push({ permission: name, known, values, note, span: c.span });
        if (!known) diagnostics.push({ severity: 'warning', code: 'unknown-permission', message: `Unknown permission "${name.slice(0, 40)}" (ignored)`, span: c.span });
        else if (PERMISSION_INFO[name].status === 'reserved') diagnostics.push({ severity: 'info', code: 'permission-unavailable', message: `Permission "${name}" is reserved and not available in this version`, span: c.span });
      }
    }
  };

  nodes(doc.children, true);

  const keys: Record<string, string[]> = {};
  const dynamic = new Set<PermissionId>();
  for (const r of reqs) { (keys[r.permission] ??= []).push(`${r.permission}:${r.key}`); if (r.dynamic) dynamic.add(r.permission); }
  const declaredKnown = declared.filter((d) => d.known).map((d) => d.permission as PermissionId);
  const used = new Set(reqs.filter((r) => !r.optional).map((r) => r.permission));
  const undeclared = declared.length ? [...used].filter((p) => !declaredKnown.includes(p)) : [];
  for (const p of undeclared) diagnostics.push({ severity: 'info', code: 'permission-undeclared', message: `The document uses "${p}" but does not declare it in @permissions`, span: reqs.find((r) => r.permission === p)!.span });
  const unused = declaredKnown.filter((p) => !used.has(p) && !reqs.some((r) => r.permission === p));
  return { declared, requirements: reqs, keys, dynamic, undeclared, unused, diagnostics };
}

function rootOf(x: Expr): string {
  if (x.type === 'Identifier') return x.name;
  if (x.type === 'Member') return rootOf(x.object);
  if (x.type === 'Index') return rootOf(x.object);
  return '*';
}
function containsEmit(x: Expr): boolean {
  if (x.type === 'Call') return (x.callee.type === 'Identifier' && x.callee.name === 'emit') || x.args.some(containsEmit);
  if (x.type === 'Conditional') return containsEmit(x.then) || containsEmit(x.else);
  if (x.type === 'Array') return x.items.some(containsEmit);
  return false;
}

/** Permissions the document would use or declared (excluding `render`), with the scopes the analysis found. */
export interface RequestedPermission { permission: PermissionId; declared: boolean; used: boolean; optional: boolean; dynamic: boolean; events: string[]; resources: string[]; note?: string; reserved: boolean }
export function requestedOf(a: Analysis): RequestedPermission[] {
  const out = new Map<PermissionId, RequestedPermission>();
  const get = (p: PermissionId) => { let r = out.get(p); if (!r) { r = { permission: p, declared: false, used: false, optional: false, dynamic: false, events: [], resources: [], reserved: PERMISSION_INFO[p].status === 'reserved' }; out.set(p, r); } return r; };
  for (const q of a.requirements) {
    const r = get(q.permission);
    r.used = true; r.dynamic ||= q.dynamic; r.optional = r.optional || q.optional;
    if (q.permission === 'events.external' && q.key !== '*') r.events.push(q.key);
    if ((q.permission === 'resources.external' || q.permission === 'resources.attachment') && q.key !== '*') r.resources.push(q.key);
  }
  for (const d of a.declared) {
    if (!d.known) continue;
    const r = get(d.permission as PermissionId);
    r.declared = true; r.note = d.note ?? r.note;
    if (d.permission === 'events.external') r.events.push(...d.values);
    if (d.permission === 'resources.external' || d.permission === 'resources.attachment') r.resources.push(...d.values);
  }
  for (const r of out.values()) { r.events = [...new Set(r.events)]; r.resources = [...new Set(r.resources)]; if (r.used) r.optional = a.requirements.filter((q) => q.permission === r.permission).every((q) => q.optional); }
  return [...out.values()].filter((r) => r.permission !== 'render');
}
