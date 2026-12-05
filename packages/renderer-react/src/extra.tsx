import { useT } from './i18n';
import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import type { Binding, RElement } from '@nextmd/core';
import { paletteColor } from '@nextmd/core';
import { ICONS } from '@nextmd/canvas';
import type { ResourceManager } from '@nextmd/runtime';
import { Donut, Gauge, Heatmap, Line } from './charts';
import type { Renderer, RendererMap, RendererProps } from './components';
import { layoutRenderers } from './layout';
import { Btn, btnProps, Gly } from './primitives';
export { Gly };

const P = (n: RElement) => n.props;
const s = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const bind = (n: RElement) => n.props.bind as Binding | undefined;
const act = (n: RElement, k: string) => (typeof n.props[k] === 'function' ? (n.props[k] as () => void) : undefined);
const padOf = (node: RElement, v: unknown): string | undefined => (Object.keys(node.sx?.self ?? {}).some((k) => k.startsWith('padding')) ? undefined : gap(v));   // see components.tsx
const gap = (v: unknown) => `calc(${Number(v) || 0} * var(--nmd-space, 4px) * var(--nmd-density, 1))`;
const ctl = 'w-full rounded-[var(--nmd-radius,8px)] border border-line bg-surface px-3 py-1.5 text-fg outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25';
const Field = ({ label, children }: { label?: unknown; children: ReactNode }) => (
  <label className="flex flex-col gap-1.5 text-sm">{label ? <span className="font-medium">{s(label)}</span> : null}{children}</label>
);
const setB = (n: RElement, v: unknown) => { bind(n)?.set(v); act(n, 'change')?.(); };

const noopSub = () => () => undefined;
/**
 * Resolves a resource reference through the host-controlled manager (never fetches by itself). Re-renders when the resource
 * settles (async resolvers), and releases it on unmount so a still-pending resolution is aborted.
 */
export function useResource(res: ResourceManager | undefined, src: unknown, kind: 'image' | 'video' | 'audio'): { url?: string; error?: string; loading: boolean } {
  const ref = typeof src === 'string' ? src : undefined;
  useSyncExternalStore(res ? res.subscribe : noopSub, () => res?.version ?? 0, () => 0);
  const cur = ref && res ? res.peek(ref, kind) : undefined;
  useEffect(() => (ref && res ? res.watch(ref, kind) : undefined), [ref, res, kind]);
  if (!ref) return { loading: false, error: 'missing source' };
  if (!cur || cur.status === 'pending') return { loading: true };
  return cur.status === 'ready' ? { url: cur.url, loading: false } : { error: cur.reason, loading: false };
}

export function Img({ node, ctx }: RendererProps) {
  const { url, error, loading } = useResource(ctx.resources, P(node).src, 'image');
  const [failed, setFailed] = useState(false);
  const ratio = /^\d+(\.\d+)?\/\d+(\.\d+)?$/.test(s(P(node).ratio)) ? s(P(node).ratio) : undefined;
  const box: CSSProperties = { aspectRatio: ratio, width: P(node).width ? Number(P(node).width) : undefined, height: P(node).height ? Number(P(node).height) : undefined, maxWidth: '100%' };
  const ph = (msg: string) => <div role="img" aria-label={s(P(node).alt)} className="flex items-center justify-center rounded-[var(--nmd-radius,8px)] border border-dashed border-line bg-surface2 p-3 text-xs text-muted" style={{ minHeight: 64, ...box }}>{msg}</div>;
  return (
    <figure className="m-0 flex flex-col gap-1.5">
      {loading ? <div className="nmd-pulse rounded-[var(--nmd-radius,8px)] bg-line" style={{ minHeight: 64, ...box }} aria-busy="true" />
        : error || failed || !url ? ph(error ? `Imagem indisponível: ${error}` : 'Falha ao carregar imagem')
        : <img src={url} alt={s(P(node).alt)} loading={P(node).lazy === false ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} onLoad={(e) => { const i = e.currentTarget, max = ctx.resources?.limits.maxPixels ?? 25_000_000; if (i.naturalWidth * i.naturalHeight > max) setFailed(true); }} className="block rounded-[var(--nmd-radius,8px)]" style={{ ...box, objectFit: s(P(node).fit) as CSSProperties['objectFit'], width: box.width ?? (ratio ? '100%' : 'auto'), height: box.height ?? 'auto' }} />}
      {P(node).caption ? <figcaption className="text-xs text-muted">{s(P(node).caption)}</figcaption> : null}
    </figure>
  );
}
export function MediaEl({ node, ctx, kind }: RendererProps & { kind: 'video' | 'audio' }) {
  const { url, error, loading } = useResource(ctx.resources, P(node).src, kind);
  if (loading) return <div className="nmd-pulse h-16 rounded-lg bg-line" aria-busy="true" />;
  if (!url) return <div className="rounded-md border border-dashed border-line p-4 text-sm text-muted">@{kind}: {error ?? 'unavailable'}</div>;
  // Playing is an effect: the gate decides (locked / not granted → paused again at once). Only a recent user gesture may ask the host for permission.
  const guard = (e: { currentTarget: HTMLMediaElement }) => { if (ctx.gate && ctx.gate.check('media.play', { resource: s(P(node).src) }, ctx.userGesture?.() ? 'gesture' : 'reactive').effect !== 'allow') e.currentTarget.pause(); };
  return kind === 'video' ? <video src={url} controls={P(node).controls !== false} onPlay={guard} className="w-full rounded-lg" /> : <audio src={url} controls onPlay={guard} className="w-full" />;
}

function Spinner({ node }: RendererProps) {
  const t = useT();
  return <span role="status" aria-label={s(P(node).label) || t.loading} className="inline-block animate-spin rounded-full border-2 border-line border-t-accent" style={{ width: Number(P(node).size) || 20, height: Number(P(node).size) || 20 }} />;
}
function Carousel({ node, ctx }: RendererProps) {
  const t = useT();
  const [local, setLocal] = useState(0);
  const b = bind(node), n = node.children.length;
  const idx = Math.min(Math.max(0, Number(b ? b.value : local) || 0), Math.max(0, n - 1));
  const go = (i: number) => { const v = (i + n) % n; b ? b.set(v) : setLocal(v); };
  if (!n) return null;
  return (
    <div role="region" aria-roledescription="carousel" className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-[var(--nmd-radius,12px)]">
        <div className="flex transition-transform duration-300" style={{ transform: `translateX(-${idx * 100}%)`, minHeight: P(node).height ? Number(P(node).height) : undefined }}>
          {node.children.map((c, i) => <div key={c.key} role="group" aria-label={`${i + 1} / ${n}`} aria-hidden={i !== idx} className="flex w-full shrink-0 flex-col gap-3 px-0.5">{ctx.renderNodes([c])}</div>)}
        </div>
      </div>
      {n > 1 ? (
        <div className="flex items-center justify-center gap-3">
          <button className="nmd-btn nmd-btn-secondary" aria-label={t.previous} onClick={() => go(idx - 1)}>‹</button>
          {P(node).dots !== false ? <div className="flex gap-1.5">{node.children.map((c, i) => <button key={c.key} aria-label={`${t.slide} ${i + 1}`} aria-current={i === idx} onClick={() => go(i)} className={`h-2 w-2 rounded-full ${i === idx ? 'bg-accent' : 'bg-line'}`} />)}</div> : null}
          <button className="nmd-btn nmd-btn-secondary" aria-label={t.next} onClick={() => go(idx + 1)}>›</button>
        </div>
      ) : null}
    </div>
  );
}
function Stepper({ node, ctx }: RendererProps) {
  const t = useT();
  const [local, setLocal] = useState(0);
  const steps = node.children.filter((c): c is RElement => c.type === 'element' && c.name === 'step');
  const b = bind(node);
  const idx = Math.min(Math.max(0, Number(b ? b.value : local) || 0), Math.max(0, steps.length - 1));
  const go = (i: number) => (b ? b.set(i) : setLocal(i));
  return (
    <div className="flex flex-col gap-4">
      <ol className="m-0 flex list-none flex-wrap gap-3 p-0">
        {steps.map((st, i) => <li key={st.key} aria-current={i === idx ? 'step' : undefined} className="flex items-center gap-2 text-sm"><button onClick={() => go(i)} className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${i < idx ? 'bg-ok text-[var(--nmd-accent-fg)]' : i === idx ? 'bg-accent text-[var(--nmd-accent-fg)]' : 'bg-line text-muted'}`}>{i < idx ? '✓' : i + 1}</button><span className={i === idx ? 'font-medium' : 'text-muted'}>{s(st.props.title)}</span></li>)}
      </ol>
      <div className="flex flex-col gap-3">{steps[idx] ? ctx.renderNodes(steps[idx]!.children) : null}</div>
      <div className="flex gap-2"><button className="nmd-btn nmd-btn-secondary" disabled={idx === 0} onClick={() => go(idx - 1)}>{t.back}</button><button className="nmd-btn nmd-btn-primary" disabled={idx >= steps.length - 1} onClick={() => go(idx + 1)}>{t.continue}</button></div>
    </div>
  );
}
function Pagination({ node }: RendererProps) {
  const t = useT();
  const [local, setLocal] = useState(1);
  const pages = Math.max(1, Math.ceil((Number(P(node).total) || 0) / (Number(P(node).pageSize) || 10)));
  const b = bind(node), cur = Math.min(pages, Math.max(1, Number(b ? b.value : local) || 1));
  const go = (i: number) => { const v = Math.min(pages, Math.max(1, i)); b ? b.set(v) : setLocal(v); };
  const list = Array.from({ length: pages }, (_, i) => i + 1).filter((i) => i === 1 || i === pages || Math.abs(i - cur) <= 1);
  return (
    <nav aria-label={t.pagination} className="flex flex-wrap items-center gap-1 text-sm">
      <button className="nmd-btn nmd-btn-ghost" disabled={cur === 1} onClick={() => go(cur - 1)} aria-label={t.previous}>‹</button>
      {list.map((i, k) => <span key={i} className="flex items-center gap-1">{k > 0 && i - list[k - 1]! > 1 ? <span className="text-muted">…</span> : null}<button aria-current={i === cur ? 'page' : undefined} onClick={() => go(i)} className={`h-8 min-w-8 rounded-[var(--nmd-radius,8px)] px-2 ${i === cur ? 'bg-accent text-[var(--nmd-accent-fg)]' : 'hover:bg-surface2'}`}>{i}</button></span>)}
      <button className="nmd-btn nmd-btn-ghost" disabled={cur === pages} onClick={() => go(cur + 1)} aria-label={t.next}>›</button>
    </nav>
  );
}
const tint = (c: unknown): CSSProperties => { const col = paletteColor(String(c ?? 'gray')); return { color: col, background: `color-mix(in srgb, ${col} 15%, transparent)`, borderColor: `color-mix(in srgb, ${col} 35%, transparent)` }; };

const Gallery: Renderer = ({ node, children, ctx }) => {
    const urls = Array.isArray(P(node).images) ? (P(node).images as unknown[]).map(s) : [];
    return <div className="nmd-grid" style={{ '--cols': Number(P(node).cols) || 3, gap: gap(P(node).gap) } as CSSProperties}>{children}{urls.map((u, i) => <Img key={i} ctx={ctx} node={{ type: 'element', key: `g${i}`, name: 'image', props: { src: u, alt: '', ratio: '1/1', fit: 'cover', lazy: true }, children: [] }}>{null}</Img>)}</div>;
  };

import { overlayRenderers } from './overlays';
import { controlRenderers } from './controls';
const baseExtra: RendererMap = {
  container: ({ node, children }) => <div className="mx-auto flex w-full flex-col gap-4" style={{ maxWidth: Number(P(node).maxWidth) || 960, padding: padOf(node, P(node).padding) }}>{children}</div>,
  overlay: ({ node, children }) => <div className="nmd-overlay" style={{ minHeight: P(node).height ? Number(P(node).height) : undefined }}>{children}</div>,
  button: ({ node, children }) => <Btn {...btnProps(node)} content={node.children.length ? <span className="nmd-btn-content">{children}</span> : undefined} onClick={act(node, 'click')} />,
  glyph: ({ node }) => <Gly name={s(P(node).name)} size={Number(P(node).size) || 20} color={P(node).color ? s(P(node).color) : undefined} />,
  chip: ({ node }) => <span className="inline-flex w-fit items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium" style={tint(P(node).color)}>{P(node).icon ? <Gly name={s(P(node).icon)} size={12} /> : null}{s(P(node).text)}</span>,
  text: ({ node }) => <span>{s(P(node).text)}</span>,
  heading: ({ node }) => { const L = Math.min(6, Math.max(1, Number(P(node).level) || 2)); const Tag = `h${L}` as 'h2'; return <Tag className="m-0 font-semibold tracking-tight" style={node.sx?.self?.fontSize !== undefined ? undefined : { fontSize: `${[1.9, 1.5, 1.25, 1.1, 1, 0.95][L - 1]}em` }}>{s(P(node).text)}</Tag>; },
  caption: ({ node }) => <span className="text-xs text-muted">{s(P(node).text)}</span>,
  carousel: Carousel, stepper: Stepper, step: ({ children }) => <>{children}</>, pagination: Pagination,
  form: ({ node, children }) => (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); act(node, 'submit')?.(); }}>
      {children}
      {act(node, 'submit') ? <button type="submit" className="nmd-btn nmd-btn-primary">{s(P(node).submitText)}</button> : null}
    </form>
  ),
  number: ({ node }) => <Field label={P(node).label}><input type="number" className={ctl} min={P(node).min as number | undefined} max={P(node).max as number | undefined} step={Number(P(node).step) || 1} value={s(bind(node)?.value)} onChange={(e) => setB(node, e.target.value === '' ? null : Number(e.target.value))} /></Field>,
  colorpicker: ({ node }) => { const v = s(bind(node)?.value) || '#000000'; return <Field label={P(node).label}><div className="flex items-center gap-2"><input type="color" aria-label={s(P(node).label) || 'cor'} className="h-9 w-12 cursor-pointer rounded border border-line bg-surface p-0.5" value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000'} onChange={(e) => setB(node, e.target.value)} /><input className={ctl} value={v} onChange={(e) => setB(node, e.target.value)} spellCheck={false} /></div></Field>; },
  datepicker: ({ node }) => <Field label={P(node).label}><input type="date" className={ctl} min={P(node).min ? s(P(node).min) : undefined} max={P(node).max ? s(P(node).max) : undefined} value={s(bind(node)?.value)} onChange={(e) => setB(node, e.target.value)} /></Field>,
  spinner: Spinner,
  empty: ({ node, children }) => <div className="flex flex-col items-center gap-1 rounded-[var(--nmd-radius,12px)] border border-dashed border-line p-6 text-center"><div className="text-2xl text-muted">∅</div><div className="font-medium">{s(P(node).title)}</div>{P(node).text ? <div className="text-sm text-muted">{s(P(node).text)}</div> : null}{children}</div>,
  image: Img,
  video: (p) => <MediaEl {...p} kind="video" />, audio: (p) => <MediaEl {...p} kind="audio" />,
  gallery: Gallery,
  'image.group': Gallery,
  'chart.area': ({ node }) => <Line node={node} area />,
  'chart.pie': ({ node }) => <Donut node={node} pie />,
  'chart.gauge': Gauge, 'chart.heatmap': Heatmap,
  emit: () => null,
};

/** Specialised renderers (controlled overlays, form controls, new buttons) override the simple ones above. */
export const extraRenderers: RendererMap = { ...baseExtra, ...overlayRenderers, ...controlRenderers, ...layoutRenderers };
