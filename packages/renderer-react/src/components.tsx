import { createElement, isValidElement, useId, useState, type ComponentType, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import type { AnimationDef, Binding, Gate, Origin, RElement, RNode, ResourcePolicy } from '@nextmd/core';
import { paletteColor, rawUiEvent } from '@nextmd/core';
import { buildScene, sceneToV, type ShapeInput, type VEl } from '@nextmd/canvas';
import type { ResourceManager } from '@nextmd/runtime';
import { Bar, Donut, Line, Radar, Scatter } from './charts';
import { useGate } from './motion';
import type { StyleRegistry } from './styles';
import { useResource } from './extra';

export interface RenderContext { /** Host-configured rendering limits (geometry items / simultaneously animated shapes per canvas). */ limits?: { maxCanvasItems?: number; maxAnimatedShapes?: number }; policy: ResourcePolicy; renderNodes(nodes: RNode[]): ReactNode; resources?: ResourceManager; dark: boolean;
  /** Where modals/drawers paint: inside the message (`contained`, default) or over the whole viewport (`viewport`, only for user-initiated opens). */
  overlay?: 'contained' | 'viewport';
  /** True when the user pressed/clicked/typed inside this view very recently (an overlay opened right after may use the viewport / take focus). */
  userGesture?: () => boolean;
  /** Read-only authorization questions (media.play, overlay.viewport, animation…). Absent = everything allowed (renderer used without a host). */
  gate?: Gate;
  /** Runs `fn` with an explicit action origin (lifecycle / reactive events never count as user gestures). */
  withOrigin?: <T>(o: Origin, fn: () => T) => T;
  /** Per-document prefix for generated keyframe names. */
  uid?: string;
  /** The validated `@animation` definitions of the document (latest render). */
  animations?: () => Record<string, AnimationDef>;
  /** Generated style rules of this view (document / design-system styles). */
  styles?: StyleRegistry;
  /** Governor lease for one running animation; `null` = refused. */
  acquireAnimation?: () => { release(): void } | null;
  /** Lets animated nodes follow runtime changes (they sit behind a memoized boundary). */
  live?: { subscribe: (l: () => void) => () => void; version: () => number };
  suspended?: () => boolean;
  /** Is this component id the target of a @timeline step? (then it gets a `data-nmd-id` marker) */
  isTarget?: (id: string) => boolean }
export interface RendererProps { node: RElement; children: ReactNode; ctx: RenderContext }
export type Renderer = ComponentType<RendererProps>;
export type RendererMap = Record<string, Renderer>;

const P = (n: RElement) => n.props;
const s = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const bind = (n: RElement): Binding | undefined => n.props.bind as Binding | undefined;
const act = (n: RElement, k: string) => (typeof n.props[k] === 'function' ? (n.props[k] as () => void) : undefined);
const gap = (v: unknown) => `calc(${Number(v) || 0} * var(--nmd-space, 4px) * var(--nmd-density, 1))`;
const BADGE: Record<string, string> = { default: 'border-transparent bg-accent text-[var(--nmd-accent-fg)]', secondary: 'border-transparent bg-surface2 text-fg', outline: 'border-line text-fg', destructive: 'border-transparent bg-err text-white' };
const tint = (c: unknown): CSSProperties => { const col = paletteColor(String(c ?? 'blue')); return { color: col, background: `color-mix(in srgb, ${col} 15%, transparent)`, borderColor: `color-mix(in srgb, ${col} 35%, transparent)` }; };

/** Maps a virtual SVG tree to React elements (React escapes everything by construction). */
function V({ v, handlers }: { v: VEl | string; handlers?: Record<string, (raw?: unknown) => void> }): ReactNode {
  if (typeof v === 'string') return v;
  const attrs: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v.attrs)) {
    if (k === 'class') attrs.className = val;
    else if (k === 'style' && typeof val === 'string') attrs.style = Object.fromEntries(val.split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); const key = d.slice(0, i); return [key.startsWith('--') ? key : key.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()), d.slice(i + 1)]; }));
    else attrs[k.startsWith('data-') ? k : k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = val;
  }
  const h = typeof v.attrs['data-h'] === 'string' ? handlers?.[v.attrs['data-h']] : undefined;
  if (h) {
    // canvas coordinates: pointer position mapped into the drawing's own viewBox units
    attrs.onClick = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
      const svg = (e.currentTarget as SVGElement).ownerSVGElement ?? (e.currentTarget as unknown as SVGSVGElement);
      const r = svg.getBoundingClientRect?.(); const vb = svg.viewBox?.baseVal;
      const sx = r && r.width && vb && vb.width ? vb.width / r.width : 1, sy = r && r.height && vb && vb.height ? vb.height / r.height : 1;
      h(rawUiEvent({ type: 'click', x: r ? (e.clientX - r.left) * sx + (vb?.x ?? 0) : 0, y: r ? (e.clientY - r.top) * sy + (vb?.y ?? 0) : 0, w: vb?.width ?? r?.width ?? 0, h: vb?.height ?? r?.height ?? 0 }));
    };
    const txt = (n: VEl | string): string => (typeof n === 'string' ? n : n.children.map(txt).join(' ')); const nm = txt(v).replace(/\s+/g, ' ').trim();
    attrs.role = 'button'; attrs.tabIndex = 0; attrs['aria-label'] = (typeof attrs['aria-label'] === 'string' && attrs['aria-label']) || nm || 'interactive shape';   // an interactive drawing always has an accessible name (its text, else a generic one)
    attrs.onKeyDown = (e: { key: string }) => { if (e.key === 'Enter' || e.key === ' ') h(rawUiEvent({ type: 'click' })); };
  }
  return createElement(v.tag, attrs, ...v.children.map((c, i) => <V key={i} v={c} handlers={handlers} />));
}

const Field = ({ label, children, inline }: { label?: unknown; children: ReactNode; inline?: boolean }) => (
  <label className={inline ? 'flex items-center gap-2 text-sm' : 'flex flex-col gap-1.5 text-sm'}>
    {inline ? children : null}
    {label ? <span className="font-medium text-fg">{isValidElement(label) ? label : s(label)}</span> : null}
    {inline ? null : children}
  </label>
);
const ctl = 'w-full rounded-[var(--nmd-radius,8px)] border border-line bg-surface px-3 py-1.5 text-fg outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25';
const opts = (n: RElement): string[] => (Array.isArray(P(n).options) ? (P(n).options as unknown[]).map(s) : []);
const setB = (n: RElement, v: unknown) => { bind(n)?.set(v); act(n, 'change')?.(); };

function CanvasView({ node, ctx }: RendererProps) {
  const uid = useId().replace(/:/g, '');
  useGate(ctx);
  const anim = !ctx.gate || ctx.gate.can('animation');                 // drawings animate only with the `animation` permission
  const scene = buildScene(node as unknown as ShapeInput, { uid, maxItems: ctx.limits?.maxCanvasItems, maxAnimated: anim ? ctx.limits?.maxAnimatedShapes : 0, transitions: anim });
  const v = sceneToV(scene);
  return (
    <div className="nmd-canvas overflow-hidden rounded-lg">
      <div style={{ maxWidth: scene.width, width: '100%' }}>
        <V handlers={scene.handlers} v={{ ...v, attrs: { ...v.attrs, width: '100%', height: 'auto', style: 'display:block;overflow:visible' } }} />
      </div>
      {scene.diagnostics.length ? <ul className="m-0 mt-1 list-none p-0 text-xs text-warn">{scene.diagnostics.map((d, i) => <li key={i}>⚠ {d}</li>)}</ul> : null}
    </div>
  );
}
const alertCls: Record<string, [string, string]> = { info: ['var(--nmd-info)', 'ℹ'], success: ['var(--nmd-ok)', '✓'], warning: ['var(--nmd-warn)', '!'], error: ['var(--nmd-err)', '✕'] };
const alertC = (kind: string): Renderer => ({ node }) => {
  const [c, icon] = alertCls[kind]!;
  return (
    <div role="alert" className="flex gap-3 rounded-lg border border-line bg-surface px-4 py-3 text-sm" style={kind === 'error' ? { color: c } : undefined}>
      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold" style={{ lineHeight: 1, color: c, borderColor: c }}>{icon}</span>
      <div>{P(node).title ? <div className="font-medium tracking-tight">{s(P(node).title)}</div> : null}<div className={kind === 'error' ? '' : 'text-muted'}>{s(P(node).text)}</div></div>
    </div>
  );
};

function TableView({ node, children }: RendererProps) {
  // rich table: semantic parts written with components (@thead / @tbody / @tr / @th / @td)
  if (node.children.some((c) => c.type === 'element' && ['thead', 'tbody', 'tfoot'].includes(c.name))) {
    return (
      <div className="overflow-x-auto">
        <table className={`nmd-table w-full border-collapse text-sm${P(node).striped ? ' nmd-table-striped' : ''}${P(node).hover !== false ? ' nmd-table-hover' : ''}`}>{children}</table>
      </div>
    );
  }
  let head: string[] = [], body: string[][] = [];
  const data = P(node).data;
  if (Array.isArray(data) && data.length) {
    const objs = data.slice(0, 1000).map((d): Record<string, unknown> => (d && typeof d === 'object' ? (d as Record<string, unknown>) : { value: d }));
    head = [...new Set(objs.flatMap((o) => Object.keys(o)))].slice(0, 30);
    body = objs.map((o) => head.map((h) => s(Object.hasOwn(o, h) ? o[h] : '')));
  } else if (node.data?.kind === 'rows' && node.data.rows.length) { head = node.data.rows[0]!; body = node.data.rows.slice(1); }
  if (!head.length) return <div className="rounded-md border border-dashed border-line p-4 text-sm text-muted">@table: no data</div>;
  return (
    <div className="overflow-x-auto">
      <table className={`nmd-table w-full border-collapse text-sm${P(node).striped ? ' nmd-table-striped' : ''}${P(node).hover !== false ? ' nmd-table-hover' : ''}`}>
        <thead><tr className="border-b border-line text-left">{head.map((h, i) => <th key={i} scope="col" className="h-10 px-2 font-medium">{h}</th>)}</tr></thead>
        <tbody>{body.map((r, i) => <tr key={i} className="border-b border-line last:border-0">{head.map((_, j) => <td key={j} className="p-2">{r[j] ?? ''}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
const ALIGN: Record<string, string> = { left: 'text-left', center: 'text-center', right: 'text-right' };
function TreeView({ node }: RendererProps) {
  const lines = node.data?.kind === 'lines' ? node.data.lines : [];
  return <ul className="m-0 list-none p-0 font-mono text-sm">{lines.map((l, i) => { const ind = l.length - l.trimStart().length; return <li key={i} style={{ paddingLeft: `${ind * 8}px` }} className="py-0.5"><span className="text-muted">{'└ '}</span>{l.trim()}</li>; })}</ul>;
}
/** Avatars load their picture through the ResourceManager like every other image: no permission → initials only, never a raw <img src>. */
function Avatar({ node, ctx }: RendererProps) {
  const size = Number(P(node).size) || 40, name = s(P(node).name);
  const { url } = useResource(ctx.resources, P(node).src, 'image');
  const [failed, setFailed] = useState(false);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  return url && !failed
    ? <img src={url} alt={name} referrerPolicy="no-referrer" onError={() => setFailed(true)} className="rounded-full object-cover" style={{ width: size, height: size }} />
    : <span className="inline-flex items-center justify-center rounded-full bg-accent font-semibold text-[var(--nmd-accent-fg)]" style={{ width: size, height: size, fontSize: size * 0.4 }} title={name}>{initials || '?'}</span>;
}

/** Component default gaps, unless the document set `gapx` / `gapy` (class rules cannot beat inline styles, so the default must step aside). */
/** The component's built-in padding, unless the author's style declares any padding (inline styles beat class rules, so the default must not be emitted then). */
const padOf = (node: RElement, v: unknown): string | undefined => (Object.keys(node.sx?.self ?? {}).some((k) => k.startsWith('padding')) ? undefined : gap(v));
const gaps = (node: RElement, v: unknown): CSSProperties => ({ columnGap: node.sx?.self?.columnGap !== undefined ? undefined : gap(v), rowGap: node.sx?.self?.rowGap !== undefined ? undefined : gap(v) });

export const baseRenderers: RendererMap = {
  events: () => null,
  timer: () => null,
  animation: () => null, keyframe: () => null, animate: () => null, parallel: () => null,                                    // scheduled by the runtime, never by the renderer                                   // document-level handlers (@events) draw nothing
  grid: ({ node, children }) => <div data-nmd-box="" data-nmd-r={P(node).responsive === true ? '' : undefined} className="nmd-grid" style={{ '--cols': Number(P(node).cols) || 2, gap: gap(P(node).gap) } as CSSProperties}>{children}</div>,
  box: ({ node, children }) => <div data-nmd-box="" className="flex flex-col" style={{ ...gaps(node, P(node).gap), alignItems: node.sx?.self?.alignItems !== undefined ? undefined : ({ start: 'flex-start', end: 'flex-end', center: 'center', stretch: 'stretch' } as Record<string, string>)[s(P(node).align)] }}>{children}</div>,
  row: ({ node, children }) => <div data-nmd-box="" className="flex" style={{ ...gaps(node, P(node).gap), alignItems: node.sx?.self?.alignItems !== undefined ? undefined : ({ start: 'flex-start', end: 'flex-end', center: 'center', stretch: 'stretch' } as Record<string, string>)[s(P(node).align)], flexWrap: P(node).wrap === false ? 'nowrap' : 'wrap' }}>{children}</div>,
  column: ({ node, children }) => <div data-nmd-box="" className="flex flex-col" style={{ ...gaps(node, P(node).gap), alignItems: node.sx?.self?.alignItems !== undefined ? undefined : ({ start: 'flex-start', end: 'flex-end', center: 'center', stretch: 'stretch' } as Record<string, string>)[s(P(node).align)] }}>{children}</div>,
  stack: ({ node, children }) => <div data-nmd-box="" className="flex flex-col" style={{ ...gaps(node, P(node).gap) }}>{children}</div>,
  spacer: ({ node }) => <div aria-hidden style={{ height: gap(P(node).size) }} />,
  divider: ({ node }) => P(node).label ? <div className="flex items-center gap-3 text-xs text-muted"><hr className="flex-1 border-line" />{s(P(node).label)}<hr className="flex-1 border-line" /></div> : <hr className="w-full border-line" />,

  card: ({ node, children }) => (
    <section data-nmd-box="" className="rounded-[var(--nmd-radius,12px)] border border-line bg-surface shadow-[var(--nmd-shadow,0_1px_2px_rgb(0_0_0/.06))]" style={{ padding: padOf(node, 6) }}>
      {P(node).title ? <h3 className="m-0 text-base font-semibold" style={{ lineHeight: 1 }}>{s(P(node).title)}</h3> : null}
      {P(node).subtitle ? <p className="m-0 mt-2 text-sm text-muted">{s(P(node).subtitle)}</p> : null}
      <div className={`flex flex-col gap-4 ${P(node).title ? 'mt-6' : ''}`}>{children}</div>
    </section>
  ),
  link: ({ node, children, ctx }) => {
    const p = P(node), href = typeof p.href === 'string' ? p.href : undefined, kind = s(p.kind);
    const body = node.children.length ? children : s(p.text) || href;
    if (!href) return <span className="nmd-link nmd-link-blocked" data-blocked="true">{body}</span>;
    const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
      if (kind === 'anchor') {
        e.preventDefault();
        const root = e.currentTarget.closest('.nmd-root');
        root?.querySelector(`[data-nmd-id="${href.slice(1)}"]`)?.scrollIntoView({ block: 'start' });
        return;
      }
      // external: the document never navigates by itself; it asks the host (deny-by-default `link.open` event). Without any security configuration the browser follows the link.
      if (ctx.gate) { e.preventDefault(); (p.open as (() => void) | undefined)?.(); }
    };
    return <a className="nmd-link" href={href} onClick={onClick} {...(kind === 'anchor' ? {} : { target: '_blank', rel: 'noopener noreferrer nofollow', referrerPolicy: 'no-referrer' as const })}>{body}</a>;
  },
  badge: ({ node, children }) => { const c = P(node).color, v = s(P(node).variant) || 'default'; return <span className={`inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${c ? '' : BADGE[v] ?? BADGE.default}`} style={c ? tint(c) : undefined}>{node.children.length ? children : s(P(node).text)}</span>; },
  avatar: Avatar,
  scope: ({ children }) => <>{children}</>,
  style: () => null, variant: () => null, useTheme: () => null,

  tab: ({ children }) => <>{children}</>,
  button: ({ node }) => <button type="button" className={`nmd-btn nmd-btn-${s(P(node).variant)}`} onClick={act(node, 'click')}>{s(P(node).text)}</button>,


  input: ({ node }) => { const b = bind(node), t = s(P(node).type); return <Field label={P(node).label}><input className={ctl} type={t} placeholder={s(P(node).placeholder)} value={s(b?.value)} onChange={(e) => setB(node, t === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value)} /></Field>; },
  textarea: ({ node }) => <Field label={P(node).label}><textarea className={ctl} rows={Number(P(node).rows) || 3} placeholder={s(P(node).placeholder)} value={s(bind(node)?.value)} onChange={(e) => setB(node, e.target.value)} /></Field>,
  slider: ({ node }) => (
    <Field label={<span className="flex w-full justify-between"><span>{s(P(node).label)}</span><span className="tabular-nums text-muted">{s(bind(node)?.value)}</span></span>}>
      <input type="range" className="w-full accent-[var(--nmd-accent)]" min={Number(P(node).min)} max={Number(P(node).max)} step={Number(P(node).step)} value={Number(bind(node)?.value) || 0} onChange={(e) => setB(node, Number(e.target.value))} />
    </Field>
  ),
  select: ({ node }) => { const o = opts(node); return <Field label={P(node).label}><select className={ctl} value={s(bind(node)?.value)} onChange={(e) => setB(node, (P(node).options as unknown[])[o.indexOf(e.target.value)])}>{o.map((x, i) => <option key={i}>{x}</option>)}</select></Field>; },
  checkbox: ({ node }) => <Field inline label={P(node).label}><input type="checkbox" className="h-4 w-4 accent-[var(--nmd-accent)]" checked={bind(node)?.value === true} onChange={(e) => setB(node, e.target.checked)} /></Field>,
  switch: ({ node }) => { const on = bind(node)?.value === true; return <div className="flex items-center gap-2 text-sm"><button type="button" role="switch" aria-checked={on} onClick={() => setB(node, !on)} className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? 'bg-accent' : 'bg-[var(--nmd-input)]'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} /></button><span>{s(P(node).label)}</span></div>; },
  radio: ({ node }) => { const o = opts(node); return <fieldset className="m-0 border-0 p-0"><legend className="mb-1.5 text-sm font-medium">{s(P(node).label)}</legend><div className="flex flex-wrap gap-4">{o.map((x, i) => <label key={i} className="flex items-center gap-2 text-sm"><input type="radio" className="accent-[var(--nmd-accent)]" checked={s(bind(node)?.value) === x} onChange={() => setB(node, (P(node).options as unknown[])[i])} />{x}</label>)}</div></fieldset>; },

  'chart.bar': Bar, 'chart.line': Line, 'chart.donut': Donut, 'chart.scatter': Scatter, 'chart.radar': Radar,

  table: TableView,
  thead: ({ children }) => <thead className="border-b border-line text-left">{children}</thead>,
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tfoot: ({ children }) => <tfoot className="border-t border-line font-medium">{children}</tfoot>,
  tr: ({ children }) => <tr className="border-b border-line last:border-0">{children}</tr>,
  th: ({ node, children }) => <th scope="col" colSpan={Math.max(1, Number(P(node).colspan) || 1)} className={`h-10 px-2 font-medium ${ALIGN[s(P(node).align)] ?? 'text-left'}`}>{node.children.length ? children : s(P(node).text)}</th>,
  td: ({ node, children }) => <td colSpan={Math.max(1, Number(P(node).colspan) || 1)} className={`p-2 align-middle ${ALIGN[s(P(node).align)] ?? 'text-left'}`}>{node.children.length ? children : s(P(node).text)}</td>,
  metric: ({ node }) => {
    const t = s(P(node).trend), neg = t.trim().startsWith('-');
    return (
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-muted">{s(P(node).label)}</span>
        <span className="text-2xl font-semibold tabular-nums">{s(P(node).value)}</span>
        {t ? <span className="text-xs font-medium" style={{ color: neg ? 'var(--nmd-err)' : 'var(--nmd-ok)' }}>{neg ? '▼' : '▲'} {t}</span> : null}
      </div>
    );
  },
  timeline: ({ node }) => (
    <ol className="m-0 list-none border-l-2 border-line p-0 pl-5">
      {(node.data?.kind === 'pairs' ? node.data.rows : []).map((r, i) => <li key={i} className="relative pb-4 last:pb-0"><span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-accent bg-surface" /><div className="text-xs font-semibold text-accent">{r.label}</div><div className="text-sm">{r.values.join(', ')}</div></li>)}
    </ol>
  ),
  tree: TreeView,
  list: ({ node }) => {
    const items = Array.isArray(P(node).items) ? (P(node).items as unknown[]).map(s) : node.data?.kind === 'lines' ? node.data.lines.map((l) => l.trim().replace(/^[-*]\s+/, '')) : [];
    const Tag = P(node).ordered ? 'ol' : 'ul';
    return <Tag className={`m-0 space-y-1 pl-5 text-sm ${P(node).ordered ? 'list-decimal' : 'list-disc'}`}>{items.map((x, i) => <li key={i}>{x}</li>)}</Tag>;
  },

  canvas: CanvasView,

  'alert.info': alertC('info'), 'alert.success': alertC('success'), 'alert.warning': alertC('warning'), 'alert.error': alertC('error'),
  progress: ({ node }) => {
    const max = Number(P(node).max) || 100, pct = Math.min(100, Math.max(0, (Number(P(node).value) / max) * 100));
    return <div className="flex flex-col gap-1">{P(node).label ? <div className="flex justify-between text-xs text-muted"><span>{s(P(node).label)}</span><span>{Math.round(pct)}%</span></div> : null}<div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} /></div></div>;
  },
  tooltip: ({ node, children }) => <span title={s(P(node).text)} className="inline-flex w-fit cursor-help flex-col gap-1 underline decoration-dotted underline-offset-4">{children}</span>,
  skeleton: ({ node }) => <div className="flex flex-col gap-2" aria-busy="true">{Array.from({ length: Math.min(20, Number(P(node).lines) || 3) }, (_, i) => <div key={i} className="nmd-pulse h-3 rounded bg-line" style={{ width: i === (Number(P(node).lines) || 3) - 1 ? '60%' : '100%' }} />)}</div>,

};
