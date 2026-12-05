import { I18nContext, resolveMessages } from './i18n';
import { Fragment, memo, useCallback, useId, type KeyboardEvent, useEffect, useMemo, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { paletteColor, resolveScheme, themeVars, type Deco, type RNode, type ThemeMode, type ThemeSet } from '@nextmd/core';
import type { Runtime } from '@nextmd/runtime';
import { baseRenderers, type RenderContext, type Renderer, type RendererMap } from './components';
import { extraRenderers } from './extra';
import { EventBoundary, inField, keyEv } from './events';
import { AnimationStyles, Decorated, Timeline } from './motion';
import { StyleRegistry, StyleSheet } from './styles';
import { renderMarkdown } from './markdown';

const classicTimeline = { ...baseRenderers, ...extraRenderers }.timeline;
/** `@timeline` with data lines is the vertical timeline; with @animate/@parallel children it is the motion timeline. */
const Classic = classicTimeline;
const timelineOrMotion: Renderer = (p) => (p.node.data || !Classic ? (Classic ? <Classic {...p} /> : null) : <Timeline node={p.node} ctx={p.ctx} />);
export const defaultRenderers: RendererMap = { ...baseRenderers, ...extraRenderers, timeline: timelineOrMotion };

export interface NextMDViewProps {
  runtime: Runtime; renderers?: RendererMap; className?: string;
  /** Host default color scheme: follow the host app (`inherit`, default), the OS (`auto`) or force one. */
  colorScheme?: ThemeMode;
  /** When true the document's own `mode` token is ignored (the host decides). */
  lockTheme?: boolean;
  /** Host-imposed high contrast: overrides document and theme colors with system colors. A document cannot opt out. */
  highContrast?: boolean;
  /** Tell the view whether the host app is dark. Default: detected from `<html class="dark">`. */
  hostDark?: boolean;
  /** Locale of the built-in UI strings (default `en`; `pt-BR` included). Author content is never translated. */
  locale?: string;
  /** Host overrides for individual built-in strings (see `EN` keys). */
  messages?: Record<string, unknown>;
  /**
   * `contained` (default): modals and drawers are drawn inside this view's box and can never cover the host app.
   * `viewport`: they cover the whole viewport, but only when opened by a user gesture inside the view (a document that opens one by itself stays contained).
   */
  overlays?: 'contained' | 'viewport';
  /**
   * Conversation lists: when true, the document is suspended (`runtime.setSuspended(true)`: no external actions, media paused,
   * animations stopped, no new resource loads) while it is far outside the viewport, and resumed when it comes back. State is kept.
   * Needs IntersectionObserver; silently inactive without it.
   */
  autoSuspend?: boolean | { rootMargin?: string };
  /**
   * `skip`: the browser skips layout and paint of this view while it is off-screen (CSS `content-visibility: auto`). The DOM stays,
   * so find-in-page and state keep working; no virtualization library is needed. Trade-off: `content-visibility: auto` implies paint containment, so menus/popovers that extend outside the message box are clipped. `render` (default): always laid out.
   */
  offscreen?: 'render' | 'skip';
}

function subscribeHost(cb: () => void) {
  if (typeof document === 'undefined') return () => undefined;
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  mq?.addEventListener('change', cb);
  return () => { mo.disconnect(); mq?.removeEventListener('change', cb); };
}
const hostSnapshot = () => (typeof document === 'undefined' ? 0 : (document.documentElement.classList.contains('dark') ? 1 : 0) | (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 2 : 0));

let UNSAFE_UNISOLATED_DEFAULT = false;
/** Tests and developer tooling ONLY: lets `NextMDView` render `untrusted-in-realm` runtimes by default. Production hosts render third-party content with @nextmd/isolated. */
export function setUnsafeUnisolatedDefault(v: boolean) { UNSAFE_UNISOLATED_DEFAULT = v; }
/**
 * Refuses to render a runtime that the host's own policy classifies as untrusted INSIDE the host DOM: third-party documents belong in the isolated backend.
 * The decision is the host's (`renderMode` / profile / `allowUnisolated`); a document cannot change it.
 */
export function NextMDView(props: NextMDViewProps & { allowUnisolated?: boolean }) {
  const t = (props.runtime as { renderTrust?: string }).renderTrust;
  if (t === 'untrusted-in-realm' && !(props.allowUnisolated ?? UNSAFE_UNISOLATED_DEFAULT)) return <div role="alert" data-nmd-refused="" style={{ padding: 8, font: '12px system-ui', border: '1px dashed currentColor' }}>Untrusted content must be rendered with the isolated backend.</div>;
  return <NextMDViewImpl {...props} />;
}
function NextMDViewImpl({ runtime, renderers, className, colorScheme = 'inherit', lockTheme = false, highContrast = false, hostDark, locale, messages, overlays = 'contained', autoSuspend, offscreen = 'render' }: NextMDViewProps) {
  const gesture = useRef(0);
  const uid = useId().replace(/[^\w]/g, '');
  const rootEl = useRef<HTMLDivElement>(null);
  const subscribe = useCallback((l: () => void) => runtime.subscribe(l), [runtime]);
  useSyncExternalStore(subscribe, () => runtime.getVersion(), () => runtime.getVersion());
  const host = useSyncExternalStore(subscribeHost, hostSnapshot, () => 0);
  const map = useMemo<RendererMap>(() => ({ ...defaultRenderers, ...renderers }), [renderers]);
  const { nodes, theme, stylingMode } = runtime.render();
  const dark = resolveScheme(theme.mode, { mode: colorScheme, lock: lockTheme, hostDark: hostDark ?? (host & 1) === 1, systemDark: (host & 2) === 2 });
  const sheet = useMemo(() => new StyleRegistry(`nmd-${uid.replace(/[^a-z0-9]/gi, '').toLowerCase()}-`), [uid]);
  const ctx = useMemo<RenderContext>(() => {
    const rl = (runtime as unknown as { limits?: { maxCanvasItems?: number; maxAnimatedShapes?: number } }).limits;
    const c: RenderContext = { limits: rl ? { maxCanvasItems: rl.maxCanvasItems, maxAnimatedShapes: rl.maxAnimatedShapes } : undefined, uid, styles: sheet, animations: () => runtime.render().animations, acquireAnimation: () => runtime.meter.acquire('animations'), live: { subscribe: runtime.subscribe.bind(runtime), version: () => runtime.getVersion() }, suspended: () => runtime.suspended, isTarget: (id) => runtime.render().targets.has(id), gate: runtime.gate, withOrigin: (o, fn) => runtime.withOrigin(o, fn), policy: runtime.policy, resources: runtime.resources, dark, overlay: overlays, userGesture: () => Date.now() - gesture.current < 1500, renderNodes: (ns) => renderNodes(ns, map, c) };
    return c;
  }, [runtime, map, dark, overlays, sheet]);
  const mark = (e?: { nativeEvent?: Event }) => { gesture.current = runtime.noteUserEvent(e?.nativeEvent?.isTrusted === true) ? Date.now() : -Infinity; };
  const locked = runtime.gate.locked;
  // Locked = safe static preview. The gate already refuses every operation; this stops the UI from pretending to be interactive.
  const block = locked ? (e: { stopPropagation(): void; preventDefault(): void }) => { e.stopPropagation(); e.preventDefault(); } : undefined;
  const suspended = runtime.suspended;
  const margin = typeof autoSuspend === 'object' ? autoSuspend.rootMargin ?? '600px' : '600px';
  useEffect(() => {
    const el = rootEl.current;
    if (!autoSuspend || !el || typeof IntersectionObserver === 'undefined') return;
    let mine = false;                                   // only undo a suspension this observer made (the host may have suspended it too)
    const io = new IntersectionObserver((es) => { for (const e of es) { if (!e.isIntersecting) { if (!runtime.suspended) { runtime.setSuspended(true); mine = true; } } else if (mine) { runtime.setSuspended(false); mine = false; } } }, { rootMargin: margin });
    io.observe(el);
    return () => { io.disconnect(); if (mine) runtime.setSuspended(false); };
  }, [runtime, autoSuspend, margin]);
  // a suspended document (off-screen / paused by the host) stops its media; CSS animations are paused by `data-nmd-suspended`
  useEffect(() => { if (suspended) rootEl.current?.querySelectorAll<HTMLMediaElement>('video,audio').forEach((m) => m.pause()); });
  // document-level lifecycle: `mount` once the view is on screen, `unmount` when it goes away (automatic origins: never user gestures)
  useEffect(() => {
    runtime.setMounted(true);
    runtime.fireDocEvent('mount', {}, 'lifecycle');
    return () => { runtime.fireDocEvent('unmount', {}, 'lifecycle'); runtime.setMounted(false); };
  }, [runtime]);
  // keyboard: only while this document has focus (the root is focusable only when the document asked for keys); never a global listener
  const wantsKeys = runtime.hasDocEvent('keyDown') || runtime.hasDocEvent('keyUp');
  const onKey = (type: 'keyDown' | 'keyUp') => (e: KeyboardEvent<HTMLDivElement>) => { if (!locked && !inField(e.target)) runtime.fireDocEvent(type, keyEv(e, type)); };
  const vars = themeVars(theme, dark) as CSSProperties;
  // an explicit `background` token paints the document's own surface (Phase 2.7: it used to be defined and never painted)
  if ((vars as Record<string, unknown>)['--nmd-bg'] !== undefined) (vars as Record<string, unknown>).background = 'var(--nmd-bg)';
  const msgs = useMemo(() => resolveMessages(locale, messages), [locale, messages]);
  return <I18nContext.Provider value={msgs}><div ref={rootEl} data-nmd-suspended={suspended || undefined} data-nmd-locked={locked || undefined} data-nmd-hc={highContrast || undefined} data-nmd-ds={stylingMode !== 'extend' ? stylingMode : undefined} className={`nmd-root ${dark ? 'nmd-dark' : 'nmd-light'} ${className ?? ''}`} style={offscreen === 'skip' ? { ...vars, contentVisibility: 'auto', containIntrinsicSize: 'auto 240px' } as CSSProperties : vars} data-nmd-scheme={dark ? 'dark' : 'light'} onPointerDownCapture={mark} onKeyDownCapture={locked ? block : mark} onKeyDown={wantsKeys ? onKey('keyDown') : undefined} onKeyUp={wantsKeys ? onKey('keyUp') : undefined} tabIndex={wantsKeys ? 0 : undefined} onTouchStartCapture={mark} onClickCapture={locked ? block : mark} onChangeCapture={block} onInputCapture={block} onSubmitCapture={block}><AnimationStyles ctx={ctx} /><StyleSheet ctx={ctx} />{renderNodes(nodes, map, ctx)}</div></I18nContext.Provider>;
}

function renderNodes(nodes: RNode[], map: RendererMap, ctx: RenderContext): ReactNode {
  return nodes.map((n) => <Item key={n.key} node={n} map={map} ctx={ctx} />);
}

/** Memoized by node identity: unchanged subtrees (same RNode from the runtime cache) are not re-rendered. */
const Item = memo(function Item({ node: n, map, ctx }: { node: RNode; map: RendererMap; ctx: RenderContext }) {
  if (n.type === 'markdown') return <MarkdownBlock source={n.source} ctx={ctx} />;
  if (n.type === 'error') return <div role="alert" className="rounded-md border border-err/40 bg-err/10 px-3 py-2 text-sm text-err">⚠ {n.message}</div>;
  const R: Renderer | undefined = Object.hasOwn(map, n.name) ? map[n.name] : undefined;
  const inner = !R ? <div className="rounded-md border border-dashed border-line p-3 text-sm text-muted">No renderer for @{n.name}</div> : <R node={n} ctx={ctx}>{renderNodes(n.children, map, ctx)}</R>;
  const body = n.events ? <EventBoundary node={n} ctx={ctx}>{inner}</EventBoundary> : inner;
  const themed = n.theme ? <div data-nmd-pass="" style={{ display: 'contents', ...(themeVars(n.theme as ThemeSet, ctx.dark) as CSSProperties) }}>{body}</div> : <Fragment>{body}</Fragment>;
  const marked = n.id && ctx.isTarget?.(n.id) ? <div data-nmd-id={n.id} data-nmd-pass="" style={{ display: 'contents' }}>{themed}</div> : themed;
  return n.deco || n.sx ? <Decorated deco={n.deco} sx={n.sx} ctx={ctx} id={n.id} events={n.events}>{marked}</Decorated> : marked;
});

const noopSub = () => () => undefined;
/**
 * Markdown with images: re-renders when an asynchronously resolved image settles, releases the images it needed on unmount (pending
 * resolutions are aborted) and rejects images whose decoded size exceeds the pixel limit. Blocks without images take the cheap path.
 */
function MarkdownBlock({ source, ctx }: { source: string; ctx: RenderContext }) {
  const res = source.includes('![') ? ctx.resources : undefined;
  useSyncExternalStore(res ? res.subscribe : noopSub, () => res?.version ?? 0, () => 0);
  const html = renderMarkdown(source, ctx.policy, ctx.resources);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!res || !root) return;
    const offs: (() => void)[] = [];
    root.querySelectorAll<HTMLElement>('[data-nmd-res]').forEach((el) => offs.push(res.watch(el.getAttribute('data-nmd-res')!, 'image')));
    const bad = (img: HTMLImageElement, why: string) => { const span = document.createElement('span'); span.className = 'nmd-blocked'; span.textContent = `[image ${why}: ${img.alt}]`; img.replaceWith(span); };
    const max = res.limits.maxPixels;
    const cleanups: (() => void)[] = [];
    root.querySelectorAll('img').forEach((img) => {
      const check = () => { if (img.naturalWidth * img.naturalHeight > max) bad(img, 'too large'); };
      const fail = () => bad(img, 'unavailable');
      if (img.complete && img.naturalWidth) check(); else { img.addEventListener('load', check); img.addEventListener('error', fail); cleanups.push(() => { img.removeEventListener('load', check); img.removeEventListener('error', fail); }); }
    });
    return () => { offs.forEach((f) => f()); cleanups.forEach((f) => f()); };
  }, [html, res]);
  return <div ref={ref} className="nmd-prose" dangerouslySetInnerHTML={{ __html: html }} />;
}
