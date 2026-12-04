import type { Scene, SceneItem } from './scene';

export interface Pt { x: number; y: number }
export interface BBox { x: number; y: number; w: number; h: number }
export interface HitResult { id?: string; path: string[]; distance: number; /** item tests performed */ tested: number; /** the work budget ran out: result is partial */ exceeded: boolean }

const nums = (d: string): number[] => (d.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) ?? []).map(Number).filter(Number.isFinite);
const pts = (s: string): Pt[] => { const n = nums(s); const o: Pt[] = []; for (let i = 0; i + 1 < n.length; i += 2) o.push({ x: n[i]!, y: n[i + 1]! }); return o; };
function pip(p: Pt, poly: Pt[]): boolean { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i]!, b = poly[j]!; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; }
const segDist = (p: Pt, a: Pt, b: Pt) => { const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)); return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)); };

/** Axis-aligned bounding box of an item in its own coordinate space (path: control-point hull, an upper bound). */
export function bbox(i: SceneItem): BBox {
  switch (i.kind) {
    case 'rect': return { x: i.x, y: i.y, w: i.w, h: i.h };
    case 'ellipse': return { x: i.cx - i.rx, y: i.cy - i.ry, w: 2 * i.rx, h: 2 * i.ry };
    case 'polygon': case 'path': { const p = i.kind === 'polygon' ? pts(i.points) : pts(i.d); if (!p.length) return { x: 0, y: 0, w: 0, h: 0 }; const xs = p.map((q) => q.x), ys = p.map((q) => q.y); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }
    case 'text': return { x: i.x - (i.anchor === 'middle' ? (i.text.length * i.size * 0.29) : i.anchor === 'end' ? i.text.length * i.size * 0.58 : 0), y: i.y - i.size / 2, w: i.text.length * i.size * 0.58, h: i.size };
    case 'icon': return { x: i.x - i.size / 2, y: i.y - i.size / 2, w: i.size, h: i.size };
    case 'group': { if (!i.children.length) return { x: i.tx, y: i.ty, w: 0, h: 0 }; const bs = i.children.map(bbox); const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y)); return { x: x + i.tx, y: y + i.ty, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y }; }
  }
}
/** Distance from a point to an item's geometry (0 when inside a filled shape). Paths use their control polyline (approximation). */
export function distance(i: SceneItem, p: Pt): number {
  switch (i.kind) {
    case 'rect': { const dx = Math.max(i.x - p.x, 0, p.x - (i.x + i.w)), dy = Math.max(i.y - p.y, 0, p.y - (i.y + i.h)); return Math.hypot(dx, dy); }
    case 'ellipse': { const nx = (p.x - i.cx) / (i.rx || 1), ny = (p.y - i.cy) / (i.ry || 1), d = Math.hypot(nx, ny); return d <= 1 ? 0 : (d - 1) * Math.min(i.rx, i.ry); }
    case 'polygon': { const q = pts(i.points); if (q.length < 2) return Infinity; if (pip(p, q)) return 0; return Math.min(...q.map((a, k) => segDist(p, a, q[(k + 1) % q.length]!))); }
    case 'path': { const q = pts(i.d); if (q.length < 2) return Infinity; return Math.min(...q.slice(1).map((b, k) => segDist(p, q[k]!, b))); }
    default: { const b = bbox(i); return Math.hypot(Math.max(b.x - p.x, 0, p.x - (b.x + b.w)), Math.max(b.y - p.y, 0, p.y - (b.y + b.h))); }
  }
}
/** Maps a pointer position (client px) to scene coordinates, and optionally to 0..1 within the scene's view box. */
export function toLocal(scene: Pick<Scene, 'viewBox'>, rect: { left: number; top: number; width: number; height: number }, clientX: number, clientY: number): { x: number; y: number; nx: number; ny: number } {
  const [vx, vy, vw, vh] = scene.viewBox, nx = rect.width ? (clientX - rect.left) / rect.width : 0, ny = rect.height ? (clientY - rect.top) / rect.height : 0;
  return { x: vx + nx * vw, y: vy + ny * vh, nx, ny };
}
const inv = (g: Extract<SceneItem, { kind: 'group' }>, p: Pt): Pt => {
  let { x, y } = p; x -= g.tx; y -= g.ty;
  if (g.scale !== 1 && g.scale !== 0) { x = g.cx + (x - g.cx) / g.scale; y = g.cy + (y - g.cy) / g.scale; }
  if (g.rotate) { const r = (-g.rotate * Math.PI) / 180, dx = x - g.cx, dy = y - g.cy; x = g.cx + dx * Math.cos(r) - dy * Math.sin(r); y = g.cy + dx * Math.sin(r) + dy * Math.cos(r); }
  return { x, y };
};
/** Topmost item under `p` (within `tolerance` px), testing at most `budget` items. Groups apply their inverse transform. Never throws. */
export function hitTest(scene: Pick<Scene, 'items'>, p: Pt, opts: { tolerance?: number; budget?: number } = {}): HitResult {
  const tol = Math.max(0, Math.min(50, opts.tolerance ?? 0)), budget = Math.max(1, Math.min(100000, opts.budget ?? 5000));
  let tested = 0, exceeded = false;
  const walk = (items: SceneItem[], q: Pt, path: string[]): HitResult | undefined => {
    for (let k = items.length - 1; k >= 0; k--) {   // later items are drawn on top
      if (tested >= budget) { exceeded = true; return undefined; }
      const it = items[k]!; tested++;
      if (it.kind === 'group') { const r = walk(it.children, inv(it, q), it.id ? [...path, it.id] : path); if (r) return { ...r, id: r.id ?? it.id }; continue; }
      const b = bbox(it); if (q.x < b.x - tol || q.x > b.x + b.w + tol || q.y < b.y - tol || q.y > b.y + b.h + tol) continue;
      const d = distance(it, q); if (d <= tol) { const id = (it as { id?: string }).id; return { id, path: id ? [...path, id] : path, distance: d, tested, exceeded: false }; }
    }
    return undefined;
  };
  const r = walk(scene.items, p, []);
  return r ? { ...r, tested, exceeded } : { path: [], distance: Infinity, tested, exceeded };
}
