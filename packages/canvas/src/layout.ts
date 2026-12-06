import { geomShape, sanitizePath, GEOM_SHAPES } from './geometry';
import { paletteColor, sanitizeColor } from '@nextmd/core';
import { ICONS } from './icons';
import { GEOMETRY_LIMITS as GL, type ClipDef, type GradientDef, type Scene, type SceneItem, type ShapeInput, type Style } from './scene';

interface Box { x: number; y: number; w: number; h: number }
interface Rec {
  node: ShapeInput; box: Box; dx: number; dy: number; state: 0 | 1 | 2;
  kids?: Rec[]; content?: Box; // container: children (final, local coords) and their bbox
  autoNode?: boolean;
}
export interface BuildOptions { uid?: string; maxItems?: number; /** Shapes that may animate at once (the rest are drawn static). Default 100. */ maxAnimated?: number; /** false: no CSS transitions (the host denied the `animation` permission). Default true. */ transitions?: boolean }

const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);
const textW = (t: string, size: number) => t.length * size * 0.58;
const CONTAINERS = new Set(['group', 'flow']);
const REL = ['rightOf', 'leftOf', 'below', 'above'] as const;

export function buildScene(canvas: ShapeInput, opts: BuildOptions = {}): Scene {
  const uid = opts.uid ?? 'nmd';
  const diagnostics: string[] = [];
  const defs: GradientDef[] = [];
  const boxes: Scene['boxes'] = {};
  const handlers: Record<string, () => void> = {};
  let hseq = 0;
  const connects: { node: ShapeInput; ofs: { x: number; y: number } }[] = [];
  const idBoxes = new Map<string, Box>();
  let itemCount = 0;
  const maxItems = opts.maxItems ?? 5000;
  const maxAnimated = opts.maxAnimated ?? 100;
  const transitions = opts.transitions !== false;
  const clipIds = new Map<string, string>(); let clipNote = false;
  let animated = 0, animNote = false, shadows = 0, shadowNote = false, depth = 0, inClip = false;
  const clips: ClipDef[] = [];

  // ---------- helpers ----------
  const color = (v: unknown, fallback?: string): string | undefined => {
    if (v && typeof v === 'object' && (v as { type?: string }).type === 'gradient') {
      const g = v as { kind: 'linear' | 'radial'; stops: string[]; angle: number };
      const id = `${uid}-g${defs.length}`;
      defs.push({ id, kind: g.kind, stops: g.stops.map(paletteColor), angle: g.angle });
      return `url(#${id})`;
    }
    const c = sanitizeColor(v);
    return c ? paletteColor(c) : fallback;
  };
  /** `transition` (seconds) for the shapes that build their own style (text, icon) */
  const tr = (p: Record<string, unknown>): Partial<Style> => (transitions && typeof p.transition === 'number' && p.transition > 0 ? { transition: Math.min(p.transition, 5) } : {});
  const style = (p: Record<string, unknown>, box: Box, defaults: Partial<Style> = {}): Style => {
    const s: Style = { ...defaults };
    const fill = color(p.fill); if (fill) s.fill = fill;
    const stroke = color(p.stroke); if (stroke) s.stroke = stroke;
    if (typeof p.strokeWidth === 'number' && (s.stroke || defaults.stroke)) s.strokeWidth = p.strokeWidth;
    if (typeof p.opacity === 'number' && p.opacity !== 1) s.opacity = Math.min(1, Math.max(0, p.opacity));
    if (p.dash === true) s.dash = true;
    else if (Array.isArray(p.dash)) { const d = p.dash.slice(0, GL.maxDashEntries).map((x) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(1000, Math.max(0, x)) : NaN)); if (d.length && d.every((x) => !Number.isNaN(x)) && d.some((x) => x > 0)) s.dash = d; else diagnostics.push('Invalid dash ignored'); }
    if (p.cap === 'butt' || p.cap === 'round' || p.cap === 'square') s.cap = p.cap;
    if (p.join === 'miter' || p.join === 'round' || p.join === 'bevel') s.join = p.join;
    if (typeof p.miterLimit === 'number' && Number.isFinite(p.miterLimit)) s.miter = Math.min(20, Math.max(1, p.miterLimit));
    if (Array.isArray(p.shadow) && p.shadow.length >= 3) {
      const [dx, dy, blur, sc] = p.shadow as unknown[], col = color(sc, 'rgba(0,0,0,.35)');
      if (typeof dx === 'number' && typeof dy === 'number' && typeof blur === 'number' && [dx, dy, blur].every(Number.isFinite) && col && !col.startsWith('url(')) {
        if (shadows < GL.maxShadows) { shadows++; s.shadow = { dx: Math.max(-GL.maxShadowOffset, Math.min(GL.maxShadowOffset, dx)), dy: Math.max(-GL.maxShadowOffset, Math.min(GL.maxShadowOffset, dy)), blur: Math.max(0, Math.min(GL.maxShadowBlur, blur)), color: col }; }
        else if (!shadowNote) { shadowNote = true; diagnostics.push(`Shadow limit (${GL.maxShadows}) exceeded: further shapes have no shadow`); }
      } else diagnostics.push('Invalid shadow ignored');
    }
    if (typeof p.animate === 'string' && p.animate !== 'none') {
      if (animated < maxAnimated) { animated++; s.anim = p.animate; }
      else if (!animNote) { animNote = true; diagnostics.push(`Animation limit (${maxAnimated}) exceeded: further shapes are drawn static`); }
    }
    if (transitions && typeof p.transition === 'number' && p.transition > 0) s.transition = Math.min(p.transition, 5);   // seconds (legacy canvas semantics)
    if (typeof p.rotate === 'number' && p.rotate !== 0) s.rotate = { deg: p.rotate, cx: box.x + box.w / 2, cy: box.y + box.h / 2 };
    if (p.fill === undefined && defaults.fill === undefined && !s.stroke) s.fill = 'var(--nmd-accent, #6366f1)';
    return s;
  };

  // ---------- natural boxes ----------
  const nodeSize = (p: Record<string, unknown>) => {
    const label = String(p.label ?? ''), shape = String(p.shape ?? 'rect');
    const tw = textW(label, 14);
    let w = num(p.width, 0), h = num(p.height, 0);
    if (!w) w = shape === 'diamond' ? tw + 72 : shape === 'circle' ? Math.max(64, tw + 28) : Math.max(84, tw + 40);
    if (!h) h = shape === 'diamond' ? 64 : shape === 'circle' ? w : 44;
    if (shape === 'circle') { w = Math.max(w, h); h = w; }
    return { w, h, label, shape };
  };
  const polyPoints = (v: unknown): [number, number][] =>
    Array.isArray(v) ? v.filter((q): q is [number, number] => Array.isArray(q) && typeof q[0] === 'number' && typeof q[1] === 'number').slice(0, 2000).map((q) => [q[0], q[1]]) : [];
  const pathNums = (d: string): number[] => {
    const out: number[] = []; let cur = '';
    for (const ch of d + ' ') {
      if ((ch >= '0' && ch <= '9') || ch === '.' || (ch === '-' && cur === '')) cur += ch;
      else { if (cur && cur !== '-' && cur !== '.') out.push(Number(cur)); cur = ch === '-' ? '-' : ''; }
    }
    return out;
  };
  const bboxOf = (xs: number[], ys: number[]): Box => {
    if (!xs.length) return { x: 0, y: 0, w: 0, h: 0 };
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  };
  const union = (bs: Box[]): Box => {
    if (!bs.length) return { x: 0, y: 0, w: 0, h: 0 };
    const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
    return { x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y };
  };

  function measure(node: ShapeInput): Rec {
    const p = node.props;
    const rec: Rec = { node, box: { x: 0, y: 0, w: 0, h: 0 }, dx: 0, dy: 0, state: 0 };
    switch (node.name) {
      case 'rect': rec.box = { x: num(p.x, 0), y: num(p.y, 0), w: num(p.width, 100), h: num(p.height, 60) }; break;
      case 'circle': { const r = num(p.r, 10); rec.box = { x: num(p.cx, 0) - r, y: num(p.cy, 0) - r, w: 2 * r, h: 2 * r }; break; }
      case 'ellipse': { const rx = num(p.rx, 20), ry = num(p.ry, 10); rec.box = { x: num(p.cx, 0) - rx, y: num(p.cy, 0) - ry, w: 2 * rx, h: 2 * ry }; break; }
      case 'line': rec.box = bboxOf([num(p.x1, 0), num(p.x2, 0)], [num(p.y1, 0), num(p.y2, 0)]); break;
      case 'polygon': { const pts = polyPoints(p.points); rec.box = bboxOf(pts.map((q) => q[0]), pts.map((q) => q[1])); break; }
      case 'path': { const n = pathNums(String(p.d ?? '')); rec.box = bboxOf(n.filter((_, i) => i % 2 === 0), n.filter((_, i) => i % 2 === 1)); break; }
      case 'star': case 'ngon': case 'triangle': case 'diamond': case 'arc': case 'sector': case 'ring': case 'arrow': { const g = geomShape(node.name, p); rec.box = g ? g.box : { x: 0, y: 0, w: 0, h: 0 }; break; }
      case 'text': {
        const size = num(p.size, 14), w = textW(String(p.text ?? ''), size), h = size * 1.3, a = p.anchor ?? 'middle';
        rec.box = { x: num(p.x, 0) - (a === 'middle' ? w / 2 : a === 'end' ? w : 0), y: num(p.y, 0) - h / 2, w, h };
        break;
      }
      case 'icon': { const s = num(p.size, 24); rec.box = { x: num(p.x, 0) - s / 2, y: num(p.y, 0) - s / 2, w: s, h: s }; break; }
      case 'node': {
        const s = nodeSize(p);
        const auto = p.x === undefined && p.y === undefined && !REL.some((r) => str(p[r]));
        rec.box = { x: num(p.x, 0), y: num(p.y, 0), w: s.w, h: s.h };
        rec.autoNode = auto;
        break;
      }
      case 'group': case 'flow': {
        rec.kids = layoutList((node.children ?? []).filter((c) => c.name !== 'connect'), node.name === 'flow' ? node : null);
        collectConnects(node);
        rec.content = union(rec.kids.map(finalBox));
        const tx = num(p.x, 0), ty = num(p.y, 0);
        rec.box = { x: rec.content.x + tx, y: rec.content.y + ty, w: rec.content.w, h: rec.content.h };
        break;
      }
      default: diagnostics.push(`@${node.name} cannot be used inside @canvas`);
    }
    return rec;
  }
  const finalBox = (r: Rec): Box => ({ x: r.box.x + r.dx, y: r.box.y + r.dy, w: r.box.w, h: r.box.h });
  const pendingConnects: ShapeInput[] = [];
  function collectConnects(n: ShapeInput) { n.children?.forEach((c) => { if (c.name === 'connect') pendingConnects.push(c); }); }

  // ---------- placement ----------
  function layoutList(nodes: ShapeInput[], flow: ShapeInput | null): Rec[] {
    const recs = nodes.filter((n) => ['rect', 'circle', 'ellipse', 'line', 'polygon', 'path', ...GEOM_SHAPES, 'text', 'icon', 'node', 'group', 'flow'].includes(n.name) || (diagnostics.push(`@${n.name} cannot be used inside @canvas`), false)).map(measure);
    if (itemCount += recs.length, itemCount > maxItems) { diagnostics.push(`Canvas item limit (${maxItems}) exceeded`); return recs.slice(0, 0); }
    if (flow) {
      const row = (flow.props.direction ?? 'row') === 'row', gap = num(flow.props.gap, 40), al = String(flow.props.align ?? 'center');
      const cross = Math.max(0, ...recs.map((r) => (row ? r.box.h : r.box.w)));
      let cur = 0;
      for (const r of recs) {
        const offCross = al === 'start' ? 0 : al === 'end' ? cross - (row ? r.box.h : r.box.w) : (cross - (row ? r.box.h : r.box.w)) / 2;
        const tx = row ? cur : offCross, ty = row ? offCross : cur;
        r.dx = tx - r.box.x; r.dy = ty - r.box.y; r.state = 2;
        cur += (row ? r.box.w : r.box.h) + gap;
      }
      return recs;
    }
    const byId = new Map<string, Rec>();
    for (const r of recs) { const id = str(r.node.props.id); if (id) byId.set(id, r); }
    const place = (r: Rec, i: number): void => {
      if (r.state === 2) return;
      if (r.state === 1) { diagnostics.push(`Circular relative placement involving "${String(r.node.props.id ?? r.node.name)}"`); return; }
      r.state = 1;
      const p = r.node.props;
      let relKey = REL.find((k) => str(p[k]));
      let ref: Rec | undefined;
      if (relKey) {
        ref = byId.get(String(p[relKey]));
        if (!ref) { diagnostics.push(`Unknown id "${String(p[relKey])}" in ${relKey}`); relKey = undefined; }
      } else if (r.autoNode && i > 0) { ref = recs[i - 1]; relKey = 'rightOf'; }
      if (relKey && ref && ref !== r) {
        place(ref, recs.indexOf(ref));
        const b = finalBox(ref), g = num(p.gap, 24), al = String(p.align ?? 'center'), { w, h } = r.box;
        const alignY = al === 'start' ? b.y : al === 'end' ? b.y + b.h - h : b.y + (b.h - h) / 2;
        const alignX = al === 'start' ? b.x : al === 'end' ? b.x + b.w - w : b.x + (b.w - w) / 2;
        const t = relKey === 'rightOf' ? { x: b.x + b.w + g, y: alignY } : relKey === 'leftOf' ? { x: b.x - g - w, y: alignY }
          : relKey === 'below' ? { x: alignX, y: b.y + b.h + g } : { x: alignX, y: b.y - g - h };
        r.dx = t.x - r.box.x; r.dy = t.y - r.box.y;
      }
      r.state = 2;
    };
    recs.forEach((r, i) => place(r, i));
    return recs;
  }

  // ---------- emit ----------
  const rootRecs = layoutList((canvas.children ?? []).filter((c) => c.name !== 'connect'), null);
  collectConnects(canvas);

  function handlerOf(p: Record<string, unknown>): string | undefined {
    if (typeof p.click !== 'function') return undefined;
    const id = `h${hseq++}`; handlers[id] = p.click as () => void; return id;
  }
  function emitInner(r: Rec, ox: number, oy: number): SceneItem[] {
    const p = r.node.props;
    const id = str(p.id);
    const fb = finalBox(r);
    if (id) {
      idBoxes.set(id, { x: fb.x + ox, y: fb.y + oy, w: fb.w, h: fb.h });
      boxes[id] = idBoxes.get(id)!;
    }
    let items: SceneItem[] = [];
    const nat = r.box;
    const st = (d?: Partial<Style>) => style(p, nat, d);
    switch (r.node.name) {
      case 'rect': items = [{ kind: 'rect', x: nat.x, y: nat.y, w: nat.w, h: nat.h, r: num(p.radius, 0), style: st(), id }]; break;
      case 'circle': items = [{ kind: 'ellipse', cx: nat.x + nat.w / 2, cy: nat.y + nat.h / 2, rx: nat.w / 2, ry: nat.h / 2, style: st(), id }]; break;
      case 'ellipse': items = [{ kind: 'ellipse', cx: nat.x + nat.w / 2, cy: nat.y + nat.h / 2, rx: nat.w / 2, ry: nat.h / 2, style: st(), id }]; break;
      case 'polygon': items = [{ kind: 'polygon', points: polyPoints(p.points).map((q) => q.join(',')).join(' '), style: st(), id }]; break;
      case 'star': case 'ngon': case 'triangle': case 'diamond': case 'arc': case 'sector': case 'ring': case 'arrow': { const g = geomShape(r.node.name, p); if (g) items = [g.kind === 'polygon' ? { kind: 'polygon', points: g.data, style: st(), id } : { kind: 'path', d: g.data, style: st(r.node.name === 'arc' ? { fill: 'none', stroke: 'currentColor', strokeWidth: 2 } : {}), id }]; break; }
      case 'path': items = [{ kind: 'path', d: sanitizePath(String(p.d ?? '')) ?? (diagnostics.push('Invalid @path data ignored'), ''), style: st({ fill: 'none', stroke: 'currentColor', strokeWidth: 2 }), id }]; break;
      case 'line': items = lineItems(num(p.x1, 0), num(p.y1, 0), num(p.x2, 0), num(p.y2, 0), p, id); break;
      case 'text': items = [{ kind: 'text', x: nat.x + (p.anchor === 'start' ? 0 : p.anchor === 'end' ? nat.w : nat.w / 2), y: nat.y + nat.h / 2, text: String(p.text ?? ''), size: num(p.size, 14), anchor: (p.anchor as 'start' | 'middle' | 'end') ?? 'middle', color: color(p.color), bold: p.bold === true, style: { ...tr(p), ...(typeof p.opacity === 'number' && p.opacity !== 1 ? { opacity: p.opacity } : {}), ...(typeof p.rotate === 'number' && p.rotate ? { rotate: { deg: p.rotate, cx: nat.x + nat.w / 2, cy: nat.y + nat.h / 2 } } : {}) } }]; break;
      case 'icon': {
        const name = String(p.name ?? '');
        const paths = Object.hasOwn(ICONS, name) ? ICONS[name]! : (diagnostics.push(`Unknown icon "${name}"`), []);
        items = [{ kind: 'icon', x: nat.x, y: nat.y, size: nat.w, paths, color: color(p.color), style: { ...tr(p) } }]; break;
      }
      case 'node': {
        const s = nodeSize(p);
        const cx = nat.x + nat.w / 2, cy = nat.y + nat.h / 2;
        const sty = style(p, nat, { fill: 'var(--nmd-node-fill, rgba(99,102,241,.14))', stroke: 'var(--nmd-node-stroke, #6366f1)', strokeWidth: 2 });
        const rot = sty.rotate; delete sty.rotate;
        const shape: SceneItem = s.shape === 'circle' ? { kind: 'ellipse', cx, cy, rx: nat.w / 2, ry: nat.h / 2, style: sty, id }
          : s.shape === 'diamond' ? { kind: 'polygon', points: `${cx},${nat.y} ${nat.x + nat.w},${cy} ${cx},${nat.y + nat.h} ${nat.x},${cy}`, style: sty, id }
          : { kind: 'rect', x: nat.x, y: nat.y, w: nat.w, h: nat.h, r: s.shape === 'pill' ? nat.h / 2 : num(p.radius, 8), style: sty, id };
        const label: SceneItem = { kind: 'text', x: cx, y: cy, text: s.label, size: 14, anchor: 'middle', color: color(p.color, 'var(--nmd-fg, currentColor)'), bold: false, style: {} };
        items = rot ? [{ kind: 'group', tx: 0, ty: 0, rotate: rot.deg, scale: 1, cx: rot.cx, cy: rot.cy, opacity: 1, children: [shape, label] }] : [shape, label];
        break;
      }
      case 'group': case 'flow': {
        const tx = num(p.x, 0), ty = num(p.y, 0);
        const kids = byZ(r.kids ?? []).flatMap((k) => emit(k, ox + r.dx + tx, oy + r.dy + ty));
        const c = r.content ?? nat;
        const o = Array.isArray(p.origin) && typeof p.origin[0] === 'number' && typeof p.origin[1] === 'number' ? (p.origin as number[]) : null;
        return [{ kind: 'group', tx: tx + r.dx, ty: ty + r.dy, rotate: num(p.rotate, 0), scale: num(p.scale, 1), cx: o ? o[0]! : c.x + c.w / 2, cy: o ? o[1]! : c.y + c.h / 2, opacity: num(p.opacity, 1), children: kids, id, handler: handlerOf(p), transition: transitions ? num(p.transition, 0) || undefined : undefined }];
      }
    }
    const h = handlerOf(p);
    if (r.dx || r.dy || h) return [{ kind: 'group', tx: r.dx, ty: r.dy, rotate: 0, scale: 1, cx: 0, cy: 0, opacity: 1, children: items, handler: h }];
    return items;
  }

  function arrowHead(x: number, y: number, ang: number, size: number, style: Style): SceneItem {
    const a = Math.PI / 7;
    const pt = (t: number) => `${round(x - size * Math.cos(ang + t))},${round(y - size * Math.sin(ang + t))}`;
    return { kind: 'polygon', points: `${round(x)},${round(y)} ${pt(a)} ${pt(-a)}`, style: { fill: style.stroke ?? 'currentColor', stroke: style.stroke ?? 'currentColor', strokeWidth: 1, opacity: style.opacity } };
  }
  function lineItems(x1: number, y1: number, x2: number, y2: number, p: Record<string, unknown>, id?: string): SceneItem[] {
    const box: Box = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
    const sty = style(p, box, { fill: 'none', stroke: 'currentColor', strokeWidth: 2 });
    const curve = num(p.curve, 0);
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    let d = `M${round(x1)} ${round(y1)} L${round(x2)} ${round(y2)}`, ang = Math.atan2(y2 - y1, x2 - x1);
    if (curve) {
      const mx = (x1 + x2) / 2 - ((y2 - y1) / len) * len * curve * 0.5, my = (y1 + y2) / 2 + ((x2 - x1) / len) * len * curve * 0.5;
      d = `M${round(x1)} ${round(y1)} Q${round(mx)} ${round(my)} ${round(x2)} ${round(y2)}`;
      ang = Math.atan2(y2 - my, x2 - mx);
    }
    const out: SceneItem[] = [{ kind: 'path', d, style: sty, id }];
    if (p.arrow === true) out.push(arrowHead(x2, y2, ang, 8 + (sty.strokeWidth ?? 2), sty));
    return out;
  }

  let idNodes: Map<string, ShapeInput> | undefined;
  const nodeById = (id: string): ShapeInput | undefined => { if (!idNodes) { const m = idNodes = new Map<string, ShapeInput>(); (function index(ns: ShapeInput[]) { for (const n of ns) { const k = str(n.props.id); if (k && !m.has(k)) m.set(k, n); index(n.children ?? []); } })(canvas.children ?? []); } return idNodes.get(id); };
  /** Depth guard + clip/mask wrapping around every emitted shape. */
  function emit(r: Rec, ox: number, oy: number): SceneItem[] {
    if (depth >= GL.maxGroupDepth) { if (depth === GL.maxGroupDepth) diagnostics.push(`Group depth limit (${GL.maxGroupDepth}) exceeded: deeper content is not drawn`); return []; }
    depth++; let out: SceneItem[];
    out = emitInner(r, ox, oy); depth--;   // depth is local to this buildScene call; an exception aborts the whole call, so no finally needed
    const p = r.node.props; if (p.clip === undefined && p.mask === undefined) return out;
    const ref = (k: 'clip' | 'mask') => { const v = str(p[k]); if (!v || inClip || !out.length) return undefined; return v; };
    for (const kind of ['clip', 'mask'] as const) {
      const id = ref(kind); if (!id) continue;
      const target = nodeById(id);
      if (!target || target === r.node || !['rect', 'circle', 'ellipse', 'polygon', 'path', 'star', 'ngon', 'triangle', 'diamond', 'arc', 'sector', 'ring', 'arrow'].includes(target.name)) { diagnostics.push(`${kind}="${id}" does not name a geometry shape`); continue; }
      const mop = typeof p.maskOpacity === 'number' && Number.isFinite(p.maskOpacity) ? Math.min(1, Math.max(0, p.maskOpacity)) : 1;
      const ck = `${kind}:${id}:${mop}`; let cid = clipIds.get(ck);   // shapes that share a clip/mask target share ONE definition: the limit counts distinct definitions, not users
      if (!cid) {
        if (clips.length >= GL.maxClips) { if (!clipNote) { clipNote = true; diagnostics.push(`Clip/mask limit (${GL.maxClips} distinct definitions) exceeded: further clipped shapes are drawn unclipped`); } continue; }
        inClip = true; let cItems: SceneItem[] = []; try { cItems = emitInner(measure(target), 0, 0); } finally { inClip = false; }
        cid = `${uid}-${kind}${clips.length}`; clipIds.set(ck, cid);
        clips.push({ id: cid, kind, items: cItems, opacity: mop });
      }
      out = [{ kind: 'group', tx: 0, ty: 0, rotate: 0, scale: 1, cx: 0, cy: 0, opacity: 1, children: out, [kind]: cid } as SceneItem];
    }
    return out;
  }
  const byZ = (rs: Rec[]) => [...rs].sort((a, b) => num(a.node.props.z, 0) - num(b.node.props.z, 0));
  const items: SceneItem[] = byZ(rootRecs).flatMap((r) => emit(r, 0, 0));

  // ---------- connectors (absolute coordinates) ----------
  for (const c of pendingConnects) {
    const p = c.props, a = idBoxes.get(String(p.from)), b = idBoxes.get(String(p.to));
    if (!a || !b) { diagnostics.push(`@connect: unknown id "${String(!a ? p.from : p.to)}"`); continue; }
    const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    let side: 'r' | 'l' | 'b' | 't';
    if (b.x > a.x + a.w) side = 'r'; else if (b.x + b.w < a.x) side = 'l'; else if (b.y > a.y + a.h) side = 'b'; else if (b.y + b.h < a.y) side = 't';
    else side = Math.abs(bc.x - ac.x) > Math.abs(bc.y - ac.y) ? (bc.x > ac.x ? 'r' : 'l') : (bc.y > ac.y ? 'b' : 't');
    const [p1, p2, n1, n2] = {
      r: [{ x: a.x + a.w, y: ac.y }, { x: b.x, y: bc.y }, [1, 0], [-1, 0]],
      l: [{ x: a.x, y: ac.y }, { x: b.x + b.w, y: bc.y }, [-1, 0], [1, 0]],
      b: [{ x: ac.x, y: a.y + a.h }, { x: bc.x, y: b.y }, [0, 1], [0, -1]],
      t: [{ x: ac.x, y: a.y }, { x: bc.x, y: b.y + b.h }, [0, -1], [0, 1]],
    }[side] as [{ x: number; y: number }, { x: number; y: number }, number[], number[]];
    const sty = style(p, a, { fill: 'none', stroke: 'var(--nmd-muted, #94a3b8)', strokeWidth: num(p.strokeWidth, 2) });
    delete sty.rotate;
    let d = `M${round(p1.x)} ${round(p1.y)} L${round(p2.x)} ${round(p2.y)}`;
    let ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    if (p.curve === true) {
      const k = Math.max(40, Math.hypot(p2.x - p1.x, p2.y - p1.y) / 2);
      const c1 = { x: p1.x + n1[0]! * k, y: p1.y + n1[1]! * k }, c2 = { x: p2.x + n2[0]! * k, y: p2.y + n2[1]! * k };
      d = `M${round(p1.x)} ${round(p1.y)} C${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(p2.x)} ${round(p2.y)}`;
      ang = Math.atan2(p2.y - c2.y, p2.x - c2.x);
    }
    items.push({ kind: 'path', d, style: sty });
    if (p.arrow !== false) items.push(arrowHead(p2.x, p2.y, ang, 9 + (sty.strokeWidth ?? 2), sty));
    const label = str(p.label);
    if (label) items.push({ kind: 'text', x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 - 8, text: label, size: 12, anchor: 'middle', color: 'var(--nmd-muted, #64748b)', bold: false, style: { halo: true } });
  }

  // ---------- viewport ----------
  const cp = canvas.props;
  const fixed = typeof cp.width === 'number' && typeof cp.height === 'number';
  let viewBox: [number, number, number, number];
  if (fixed) viewBox = [0, 0, Math.min(GL.maxSide, Math.max(1, cp.width as number)), Math.min(GL.maxSide, Math.max(1, cp.height as number))];
  else {
    const all = [...idBoxes.values(), ...rootRecs.filter((r) => !str(r.node.props.id)).map(finalBox)];
    const b = union(all);
    const pad = num(cp.padding, 16);
    viewBox = [Math.floor(b.x - pad), Math.floor(b.y - pad), Math.ceil(b.w + 2 * pad), Math.ceil(b.h + 2 * pad)];
    if (!all.length) viewBox = [0, 0, 200, 100];
  }
  const bg = color(cp.bg);
  return { width: viewBox[2], height: viewBox[3], viewBox, auto: !fixed, bg, grid: cp.grid === true, defs, clips, items, diagnostics, boxes, handlers };
}
const round = (n: number) => Math.round(n * 100) / 100;
