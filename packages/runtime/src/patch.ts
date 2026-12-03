import type { Arg, CapabilityInput, Diagnostic, Document, ElementNode, Node, Registry, Span } from '@nextmd/core';
import { propAlias } from '@nextmd/core';
import { parse } from '@nextmd/parser';
import { compileAst, type Compiled } from './runtime';

/**
 * Patches operate on the document IR (the AST before linking), addressing components by stable `id`.
 * Textual form (compact, LLM-friendly):
 *
 *   @patch(base=3)                      // base is optional: conflict check against the instance version
 *     @set("revenue", title="Receita", type="chart.line")
 *     @data("revenue")                  // replace the body
 *       Jan: 1
 *     @insert(after="revenue")          // or into="id" / before="id", optional at=N
 *       @metric("Novo", 1)
 *     @replace("old")
 *       @card("New", id="old")
 *     @move("a", before="b")
 *     @remove("c")
 *
 * Shorthand: `@patch("revenue", type="chart.line")` + body = set props, rename and replace the body.
 */
export type Where = { into: string } | { after: string } | { before: string };
export type PatchOp =
  | { op: 'set'; target: string; args: Arg[]; span: Span }
  | { op: 'data'; target: string; nodes: Node[]; span: Span }
  | { op: 'replace'; target: string; nodes: Node[]; span: Span }
  | { op: 'insert'; where: Where; at?: number; nodes: Node[]; span: Span }
  | { op: 'remove'; target: string; span: Span }
  | { op: 'move'; target: string; where: Where; at?: number; span: Span };
export interface Patch { base?: number; ops: PatchOp[]; span: Span }

const OPS = new Set(['set', 'data', 'replace', 'insert', 'remove', 'move']);
const MAX_OPS = 200;

const word = (a: Arg | undefined): string | undefined => (a?.value.type === 'Literal' ? (a.value.value === null ? undefined : String(a.value.value)) : a?.value.type === 'Identifier' ? a.value.name : undefined);
const named = (n: ElementNode, k: string) => n.args.find((a) => a.name === k);

export function parsePatch(text: string, opts: { maxOps?: number } = {}): { patches: Patch[]; diagnostics: Diagnostic[] } {
  const MAX = opts.maxOps ?? MAX_OPS;
  const { document, diagnostics } = parse(text);
  const out: Diagnostic[] = [...diagnostics];
  const bad = (code: string, message: string, span: Span) => out.push({ severity: 'error', code, message, span, phase: 'semantic' });
  const patches: Patch[] = [];
  for (const top of document.children) {
    if (top.type !== 'Element' || top.name !== 'patch') { bad('not-a-patch', 'Only @patch blocks are allowed in a patch document', top.span); continue; }
    const base = named(top, 'base'); const baseN = base && base.value.type === 'Literal' && typeof base.value.value === 'number' ? base.value.value : undefined;
    const ops: PatchOp[] = [];
    const kids = top.children.filter((c) => c.type !== 'Markdown' || c.raw.trim());
    const block = kids.length > 0 && kids.every((c) => c.type === 'Element' && OPS.has(c.name));
    if (block) {
      for (const c of kids as ElementNode[]) {
        const t = word(c.args.find((a) => !a.name));
        const where = (): Where | undefined => {
          for (const k of ['into', 'after', 'before'] as const) { const v = word(named(c, k)); if (v) return { [k]: v } as Where; }
          return undefined;
        };
        const at = named(c, 'at')?.value; const atN = at && at.type === 'Literal' && typeof at.value === 'number' ? at.value : undefined;
        switch (c.name) {
          case 'set': if (!t) bad('bad-patch', '@set needs a target id', c.span); else if (c.args.filter((a) => !a.name).length > 1) bad('bad-patch', '@set takes the target id plus named properties (name=value)', c.span); else ops.push({ op: 'set', target: t, args: c.args.filter((a) => a.name), span: c.span }); break;
          case 'data': if (!t) bad('bad-patch', '@data needs a target id', c.span); else ops.push({ op: 'data', target: t, nodes: c.children, span: c.span }); break;
          case 'replace': if (!t) bad('bad-patch', '@replace needs a target id', c.span); else ops.push({ op: 'replace', target: t, nodes: c.children, span: c.span }); break;
          case 'remove': if (!t) bad('bad-patch', '@remove needs a target id', c.span); else ops.push({ op: 'remove', target: t, span: c.span }); break;
          case 'insert': { const w = where(); if (!w) bad('bad-patch', '@insert needs into=, after= or before=', c.span); else ops.push({ op: 'insert', where: w, at: atN, nodes: c.children, span: c.span }); break; }
          case 'move': { const w = where(); if (!t || !w) bad('bad-patch', '@move needs a target and into=/after=/before=', c.span); else ops.push({ op: 'move', target: t, where: w, at: atN, span: c.span }); break; }
        }
      }
    } else {
      const t = word(top.args.find((a) => !a.name));
      if (!t) { bad('bad-patch', '@patch needs a target id (or operations inside)', top.span); continue; }
      const props = top.args.filter((a) => a.name && a.name !== 'base');
      if (props.length) ops.push({ op: 'set', target: t, args: props, span: top.span });
      if (kids.length) ops.push({ op: 'data', target: t, nodes: top.children, span: top.span });
      if (!ops.length) bad('empty-patch', 'Patch has no changes', top.span);
    }
    if (ops.length > MAX) { bad('limit-ops', `Patch exceeds ${MAX} operations`, top.span); continue; }
    patches.push({ base: baseN, ops, span: top.span });
  }
  return { patches, diagnostics: out };
}

// ---------- application ----------
const lists = (n: Node): Node[][] => (n.type === 'Element' || n.type === 'For' || n.type === 'Component' ? [n.children] : n.type === 'If' ? n.branches.map((b) => b.children) : []);
function withList(n: Node, k: number, list: Node[]): Node {
  if (n.type === 'Element' || n.type === 'For' || n.type === 'Component') return { ...n, children: list };
  if (n.type === 'If') return { ...n, branches: n.branches.map((b, i) => (i === k ? { ...b, children: list } : b)) };
  return n;
}
const idOf = (n: Node): string | undefined => {
  if (n.type !== 'Element') return undefined;
  const a = n.args.find((x) => x.name === 'id');
  return a && a.value.type === 'Literal' && typeof a.value.value === 'string' ? a.value.value : undefined;
};
function countId(nodes: Node[], id: string): number {
  let c = 0;
  for (const n of nodes) { if (idOf(n) === id) c++; for (const l of lists(n)) c += countId(l, id); }
  return c;
}
/** Applies `f` to the first list (depth-first) for which it returns a new list; returns the rebuilt tree or null. */
function editLists(nodes: Node[], f: (list: Node[]) => Node[] | null): Node[] | null {
  const r = f(nodes);
  if (r) return r;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!;
    const ls = lists(n);
    for (let k = 0; k < ls.length; k++) {
      const nr = editLists(ls[k]!, f);
      if (nr) return [...nodes.slice(0, i), withList(n, k, nr), ...nodes.slice(i + 1)];
    }
  }
  return null;
}
function findNode(nodes: Node[], id: string): Node | undefined {
  for (const n of nodes) { if (idOf(n) === id) return n; for (const l of lists(n)) { const r = findNode(l, id); if (r) return r; } }
  return undefined;
}

export interface PatchResult { ok: boolean; compiled?: Compiled; diagnostics: Diagnostic[] }

/** Applies a patch atomically to `ast`. Returns the recompiled document or the reasons for rejection. */
export function applyPatch(ast: Document, before: Compiled, patch: Patch, registry: Registry, caps?: CapabilityInput): PatchResult {
  const diags: Diagnostic[] = [];
  const fail = (code: string, message: string, span: Span): PatchResult => { diags.push({ severity: 'error', code, message, span, phase: 'semantic' }); return { ok: false, diagnostics: diags }; };
  let nodes = ast.children;

  const checkTarget = (id: string, span: Span): PatchResult | null => {
    const c = countId(nodes, id);
    return c === 1 ? null : fail(c === 0 ? 'unknown-target' : 'ambiguous-id', c === 0 ? `No component with id "${id}"` : `id "${id}" is used ${c} times`, span);
  };
  const insertAt = (list: Node[], ins: Node[], at: number | undefined) => { const i = at === undefined ? list.length : Math.max(0, Math.min(list.length, at)); return [...list.slice(0, i), ...ins, ...list.slice(i)]; };
  const place = (where: Where, ins: Node[], at: number | undefined, span: Span): PatchResult | null => {
    if ('into' in where) {
      if (where.into === 'root') { nodes = insertAt(nodes, ins, at); return null; }
      const bad = checkTarget(where.into, span); if (bad) return bad;
      const r = editLists(nodes, (l) => { const i = l.findIndex((n) => idOf(n) === where.into); const t = l[i]; return t && t.type === 'Element' ? [...l.slice(0, i), { ...t, children: insertAt(t.children, ins, at) }, ...l.slice(i + 1)] : null; });
      if (r) nodes = r; return null;
    }
    const id = 'after' in where ? where.after : where.before;
    const bad = checkTarget(id, span); if (bad) return bad;
    const r = editLists(nodes, (l) => { const i = l.findIndex((n) => idOf(n) === id); return i < 0 ? null : insertAt(l, ins, 'after' in where ? i + 1 : i); });
    if (r) nodes = r; return null;
  };

  for (const op of patch.ops) {
    if (op.op === 'insert') { const e = place(op.where, op.nodes, op.at, op.span); if (e) return e; continue; }
    const bad = checkTarget(op.target, op.span); if (bad) return bad;
    const edit = (g: (list: Node[], i: number) => Node[]) => { const r = editLists(nodes, (l) => { const i = l.findIndex((n) => idOf(n) === op.target); return i < 0 ? null : g(l, i); }); if (r) nodes = r; };
    switch (op.op) {
      case 'remove': edit((l, i) => [...l.slice(0, i), ...l.slice(i + 1)]); break;
      case 'replace': edit((l, i) => [...l.slice(0, i), ...op.nodes, ...l.slice(i + 1)]); break;
      case 'data': edit((l, i) => { const t = l[i]!; return t.type === 'Element' ? [...l.slice(0, i), { ...t, children: op.nodes }, ...l.slice(i + 1)] : l; }); break;
      case 'move': {
        const node = findNode(nodes, op.target)!;
        if ('into' in op.where && op.where.into === op.target) return fail('bad-move', 'Cannot move a component into itself', op.span);
        edit((l, i) => [...l.slice(0, i), ...l.slice(i + 1)]);
        const e = place(op.where, [node], op.at, op.span); if (e) return e;
        break;
      }
      case 'set': edit((l, i) => {
        const t = l[i]!;
        if (t.type !== 'Element') return l;
        let args = t.args, name = t.name;
        for (const a of op.args) {
          if (a.name === 'type') { const v = word(a); if (v) name = v; continue; }
          const key = propAlias(a.name!);
          const idx = args.findIndex((x) => x.name && propAlias(x.name) === key);
          args = idx >= 0 ? args.map((x, k) => (k === idx ? { ...a } : x)) : [...args, a];
        }
        return [...l.slice(0, i), { ...t, name, args }, ...l.slice(i + 1)];
      }); break;
    }
  }

  const next: Document = { ...ast, children: nodes };
  const compiled = compileAst(next, [], registry, caps, before.mode);
  const had = new Set(before.diagnostics.filter((d) => d.severity === 'error').map((d) => d.code + d.message));
  const introduced = compiled.diagnostics.filter((d) => d.severity === 'error' && !had.has(d.code + d.message));
  if (introduced.length) return { ok: false, diagnostics: [...diags, ...introduced.map((d) => ({ ...d, message: `Patch rejected: ${d.message}` }))] };
  return { ok: true, compiled, diagnostics: compiled.diagnostics.filter((d) => d.severity !== 'error') };
}
