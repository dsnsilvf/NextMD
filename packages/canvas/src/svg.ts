import type { GradientDef, Scene, SceneItem, Style } from './scene';

/** Minimal virtual element tree: rendered to React by the React renderer or serialized to an SVG string. */
export interface VEl { tag: string; attrs: Record<string, string | number>; children: (VEl | string)[] }
const el = (tag: string, attrs: VEl['attrs'], children: VEl['children'] = []): VEl => ({ tag, attrs, children });

function styleAttr(s: Style): string {
  const parts: string[] = [];
  if (s.fill !== undefined) parts.push(`fill:${s.fill}`);
  if (s.stroke !== undefined) parts.push(`stroke:${s.stroke}`);
  if (s.strokeWidth !== undefined) parts.push(`stroke-width:${s.strokeWidth}`);
  if (s.opacity !== undefined) parts.push(`opacity:${s.opacity}`);
  if (Array.isArray(s.dash)) parts.push(`stroke-dasharray:${s.dash.join(' ')}`); else if (s.dash) parts.push('stroke-dasharray:6 5');
  if (s.cap) parts.push(`stroke-linecap:${s.cap}`);
  if (s.join) parts.push(`stroke-linejoin:${s.join}`);
  if (s.miter !== undefined) parts.push(`stroke-miterlimit:${s.miter}`);
  if (s.shadow) parts.push(`filter:drop-shadow(${s.shadow.dx}px ${s.shadow.dy}px ${s.shadow.blur}px ${s.shadow.color})`);
  if (s.transition) parts.push(`transition:all ${s.transition}s ease`);
  return parts.join(';');
}
function common(s: Style, id?: string): VEl['attrs'] {
  const a: VEl['attrs'] = {};
  const st = styleAttr(s); if (st) a.style = st;
  if (s.rotate) a.transform = `rotate(${s.rotate.deg} ${s.rotate.cx} ${s.rotate.cy})`;
  if (s.anim) a.class = `nmd-anim-${s.anim}`;
  if (id) a['data-id'] = id;
  return a;
}

export function itemToV(i: SceneItem): VEl {
  switch (i.kind) {
    case 'rect': return el('rect', { x: i.x, y: i.y, width: i.w, height: i.h, rx: i.r, ...common(i.style, i.id) });
    case 'ellipse': return el('ellipse', { cx: i.cx, cy: i.cy, rx: i.rx, ry: i.ry, ...common(i.style, i.id) });
    case 'path': return el('path', { d: i.d, ...common(i.style, i.id) });
    case 'polygon': return el('polygon', { points: i.points, ...common(i.style, i.id) });
    case 'text': {
      const a = common(i.style);
      const parts = [i.color ? `fill:${i.color}` : 'fill:currentColor', typeof a.style === 'string' ? a.style : ''].filter(Boolean);
      if (i.style.halo) parts.push('stroke:var(--nmd-bg, #fff)', 'stroke-width:4', 'paint-order:stroke');
      return el('text', { ...a, x: i.x, y: i.y, 'font-size': i.size, 'text-anchor': i.anchor, 'dominant-baseline': 'central', 'font-weight': i.bold ? 700 : 400, 'font-family': 'inherit', style: parts.join(';') }, [i.text]);
    }
    case 'icon': return el('g', { transform: `translate(${i.x - i.size / 2} ${i.y - i.size / 2}) scale(${i.size / 24})`, style: `fill:none;stroke:${i.color ?? 'currentColor'};stroke-width:2;stroke-linecap:round;stroke-linejoin:round${i.style.transition ? `;transition:all ${i.style.transition}s ease` : ''}` }, i.paths.map((d) => el('path', { d })));
    case 'group': {
      const t: string[] = [];
      if (i.tx || i.ty) t.push(`translate(${i.tx} ${i.ty})`);
      if (i.rotate) t.push(`rotate(${i.rotate} ${i.cx} ${i.cy})`);
      if (i.scale !== 1) t.push(`translate(${i.cx} ${i.cy}) scale(${i.scale}) translate(${-i.cx} ${-i.cy})`);
      const a: VEl['attrs'] = {};
      const css: string[] = [];
      if (i.transition) {
        // CSS transforms animate when reactive values change (SVG transform attributes cannot)
        css.push(`transform:translate(${i.tx}px,${i.ty}px) rotate(${i.rotate}deg) scale(${i.scale})`, `transform-origin:${i.cx}px ${i.cy}px`, 'transform-box:view-box', `transition:transform ${i.transition}s ease, opacity ${i.transition}s ease`);
      } else if (t.length) a.transform = t.join(' ');
      if (i.handler) { a['data-h'] = i.handler; css.push('cursor:pointer'); }
      if (css.length) a.style = css.join(';');
      if (i.opacity !== 1) a.opacity = i.opacity;
      if (i.id) a['data-id'] = i.id;
      if (i.clip) a['clip-path'] = `url(#${i.clip})`;
      if (i.mask) a.mask = `url(#${i.mask})`;
      return el('g', a, i.children.map(itemToV));
    }
  }
}
function clipToV(c: Scene['clips'][number]): VEl {
  if (c.kind === 'clip') return el('clipPath', { id: c.id }, c.items.map(itemToV));
  const white = (i: SceneItem): SceneItem => (i.kind === 'group' ? { ...i, children: i.children.map(white) } : i.kind === 'text' || i.kind === 'icon' ? i : { ...i, style: { fill: '#fff', opacity: c.opacity } } as SceneItem);
  return el('mask', { id: c.id }, c.items.map((i) => itemToV(white(i))));
}
function defToV(d: GradientDef): VEl {
  const stops = d.stops.map((c, k) => el('stop', { offset: d.stops.length === 1 ? 0 : k / (d.stops.length - 1), 'stop-color': c }));
  if (d.kind === 'radial') return el('radialGradient', { id: d.id }, stops);
  const r = (d.angle * Math.PI) / 180, dx = Math.cos(r) / 2, dy = Math.sin(r) / 2;
  return el('linearGradient', { id: d.id, x1: 0.5 - dx, y1: 0.5 - dy, x2: 0.5 + dx, y2: 0.5 + dy }, stops);
}
export function sceneToV(s: Scene): VEl {
  const kids: VEl[] = [];
  if (s.defs.length || s.clips.length) kids.push(el('defs', {}, [...s.defs.map(defToV), ...s.clips.map(clipToV)]));
  const [vx, vy, vw, vh] = s.viewBox;
  if (s.bg) kids.push(el('rect', { x: vx, y: vy, width: vw, height: vh, style: `fill:${s.bg}` }));
  if (s.grid) {
    const g: VEl[] = [];
    for (let x = Math.ceil(vx / 20) * 20; x < vx + vw; x += 20) g.push(el('line', { x1: x, y1: vy, x2: x, y2: vy + vh }));
    for (let y = Math.ceil(vy / 20) * 20; y < vy + vh; y += 20) g.push(el('line', { x1: vx, y1: y, x2: vx + vw, y2: y }));
    kids.push(el('g', { style: 'stroke:currentColor;opacity:.12;stroke-width:1' }, g));
  }
  kids.push(...s.items.map(itemToV));
  return el('svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: s.viewBox.join(' '), width: s.width, height: s.height }, kids);
}

const esc = (v: string | number) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
export function serialize(v: VEl | string): string {
  if (typeof v === 'string') return esc(v);
  const attrs = Object.entries(v.attrs).map(([k, val]) => ` ${k}="${esc(val)}"`).join('');
  return v.children.length ? `<${v.tag}${attrs}>${v.children.map(serialize).join('')}</${v.tag}>` : `<${v.tag}${attrs}/>`;
}
export const sceneToSvg = (s: Scene): string => serialize(sceneToV(s));
