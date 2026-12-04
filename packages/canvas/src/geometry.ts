/** Typed parametric shapes → polygon points / path data. Inputs are clamped finite numbers; output never contains raw user text. */
const fin = (v: unknown, d: number, lo = -1e5, hi = 1e5): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const r2 = (n: number) => Math.round(n * 100) / 100;
export const GEOM_SHAPES = ['star', 'ngon', 'triangle', 'diamond', 'arc', 'sector', 'ring', 'arrow'] as const;
export type GeomShape = (typeof GEOM_SHAPES)[number];
export interface GeomOut { kind: 'polygon' | 'path'; data: string; box: { x: number; y: number; w: number; h: number } }

function poly(pts: [number, number][]): GeomOut {
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { kind: 'polygon', data: pts.map((q) => `${r2(q[0])},${r2(q[1])}`).join(' '), box: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } };
}
const pol = (cx: number, cy: number, r: number, a: number): [number, number] => [cx + r * Math.cos(a), cy + r * Math.sin(a)];

export function geomShape(name: string, p: Record<string, unknown>): GeomOut | undefined {
  const cx = fin(p.cx, 0), cy = fin(p.cy, 0), r = Math.abs(fin(p.r, 20, 0, 1e4));
  const rot = (fin(p.rotation, 0) * Math.PI) / 180 - Math.PI / 2;
  switch (name) {
    case 'star': {
      const n = Math.round(fin(p.points, 5, 3, 64)), ri = Math.abs(fin(p.inner, r * 0.5, 0, r));
      const pts: [number, number][] = [];
      for (let i = 0; i < n * 2; i++) pts.push(pol(cx, cy, i % 2 ? ri : r, rot + (i * Math.PI) / n));
      return poly(pts);
    }
    case 'ngon': case 'triangle': case 'diamond': {
      const n = name === 'triangle' ? 3 : name === 'diamond' ? 4 : Math.round(fin(p.sides, 6, 3, 64));
      const pts: [number, number][] = [];
      for (let i = 0; i < n; i++) pts.push(pol(cx, cy, r, rot + (i * 2 * Math.PI) / n));
      return poly(pts);
    }
    case 'arc': case 'sector': case 'ring': {
      const a0 = (fin(p.start, 0) * Math.PI) / 180 - Math.PI / 2;
      let sweep = fin(p.sweep, 90, -360, 360); if (Math.abs(sweep) >= 360) sweep = 359.99 * Math.sign(sweep);
      const a1 = a0 + (sweep * Math.PI) / 180, large = Math.abs(sweep) > 180 ? 1 : 0, sf = sweep >= 0 ? 1 : 0;
      const [x0, y0] = pol(cx, cy, r, a0), [x1, y1] = pol(cx, cy, r, a1);
      const box = { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r };
      if (name === 'arc') return { kind: 'path', data: `M${r2(x0)} ${r2(y0)}A${r2(r)} ${r2(r)} 0 ${large} ${sf} ${r2(x1)} ${r2(y1)}`, box };
      if (name === 'sector') return { kind: 'path', data: `M${r2(cx)} ${r2(cy)}L${r2(x0)} ${r2(y0)}A${r2(r)} ${r2(r)} 0 ${large} ${sf} ${r2(x1)} ${r2(y1)}Z`, box };
      const ri = Math.abs(fin(p.inner, r * 0.6, 0, r));
      const [x2, y2] = pol(cx, cy, ri, a1), [x3, y3] = pol(cx, cy, ri, a0);
      return { kind: 'path', data: `M${r2(x0)} ${r2(y0)}A${r2(r)} ${r2(r)} 0 ${large} ${sf} ${r2(x1)} ${r2(y1)}L${r2(x2)} ${r2(y2)}A${r2(ri)} ${r2(ri)} 0 ${large} ${sf ? 0 : 1} ${r2(x3)} ${r2(y3)}Z`, box };
    }
    case 'arrow': {
      const x1 = fin(p.x1, 0), y1 = fin(p.y1, 0), x2 = fin(p.x2, 50), y2 = fin(p.y2, 0), w = Math.abs(fin(p.width, 6, 0.5, 200));
      const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len, nx = -uy, ny = ux;
      const hl = Math.min(len * 0.5, w * 2.5), hw = w * 1.5, bx = x2 - ux * hl, by = y2 - uy * hl;
      return poly([[x1 + nx * w / 2, y1 + ny * w / 2], [bx + nx * w / 2, by + ny * w / 2], [bx + nx * hw, by + ny * hw], [x2, y2], [bx - nx * hw, by - ny * hw], [bx - nx * w / 2, by - ny * w / 2], [x1 - nx * w / 2, y1 - ny * w / 2]]);
    }
  }
  return undefined;
}

/** Strict path grammar: commands MLHVCSQTAZ (abs/rel), finite numbers, bounded count. Returns canonical string or undefined. */
export function sanitizePath(d: string, maxCmds = 2000): string | undefined {
  const re = /([MmLlHhVvCcSsQqTtAaZz])|(-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|[\s,]+/y;
  const arity: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
  const toks: (string | number)[] = []; let m: RegExpExecArray | null; re.lastIndex = 0;
  while (re.lastIndex < d.length) { m = re.exec(d); if (!m) return undefined; if (m[1]) toks.push(m[1]); else if (m[2] !== undefined) { const n = Number(m[2]); if (!Number.isFinite(n) || Math.abs(n) > 1e6) return undefined; toks.push(n); } }
  let i = 0, cmds = 0; const out: string[] = [];
  while (i < toks.length) {
    const c = toks[i++]; if (typeof c !== 'string') return undefined;
    const k = arity[c.toLowerCase()]; out.push(c);
    if (k === 0) { cmds++; continue; }
    let groups = 0;
    while (i < toks.length && typeof toks[i] === 'number') {
      if (i + k > toks.length) return undefined;
      for (let j = 0; j < k; j++) { if (typeof toks[i + j] !== 'number') return undefined; out.push(String(toks[i + j])); }
      i += k; groups++; if (++cmds > maxCmds) return undefined;
    }
    if (!groups) return undefined;
  }
  return out.length ? out.join(' ') : undefined;
}
