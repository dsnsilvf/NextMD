import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type AnimationEvent as RAnimationEvent } from 'react';
import { paletteColor, rawUiEvent, type AnimationDef, type Deco, type EventHandler, type RElement, type Sx } from '@nextmd/core';
import { selfTransition, useStyleClass } from './styles';
import type { RenderContext } from './components';

/**
 * Motion. Everything that moves is described by typed, clamped values produced by the runtime (see `@animation`, `transition=`, `@timeline`);
 * the strings written here are built only from numbers, allowlisted keywords and palette colors — never from document text.
 * Every animation is gated: it needs the `animation` permission, a governor lease, honors reduced motion, stops on lock / revoke / suspend.
 */
const NO_DECO: Deco = {};
const EASE: Record<string, string> = { linear: 'linear', ease: 'ease', 'ease-in': 'ease-in', 'ease-out': 'ease-out', 'ease-in-out': 'ease-in-out' };
/** Motion may move content only inside the message: the root clips as soon as any element moves or animates (styled by `.nmd-root[data-nmd-motion]`). */
export const confineMotion = (el: Element | null | undefined): void => { el?.closest('.nmd-root')?.setAttribute('data-nmd-motion', ''); };
/** Own-property lookup: document-supplied names (`constructor`, `__proto__`…) must never resolve through Object.prototype. */
const own = <T,>(o: Record<string, T> | undefined, k: unknown): T | undefined => (o && typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : undefined);
const ease = (k: unknown): string => own(EASE, k) ?? 'ease';
const DIR = new Set(['normal', 'reverse', 'alternate', 'alternate-reverse']);
const FILL = new Set(['none', 'forwards', 'backwards', 'both']);
const BUILTIN = new Set(['pulse', 'fade', 'spin', 'draw']);
const n2 = (v: number) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0);
export const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Re-renders the component when the host's authorization state changes (grant, revoke, lock, unlock, policy). */
export function useGate(ctx: RenderContext): number {
  const v = useRef(0);
  return useSyncExternalStore((l) => ctx.gate?.subscribe(() => { v.current++; l(); }) ?? (() => undefined), () => v.current, () => 0);
}
const NOSUB = (_l: () => void) => () => undefined;
/** Re-renders when the runtime changed (only for nodes that animate: `on` is static per node, the hook order never changes). */
function useLive(ctx: RenderContext, on = true) { useSyncExternalStore(on && ctx.live ? ctx.live.subscribe : NOSUB, on && ctx.live ? ctx.live.version : () => 0, () => 0); }

const css = (c: string) => paletteColor(c);
/** `@keyframes` text for the validated definitions of one document. Uses only numbers, allowlisted keywords and sanitized colors. */
export function keyframesCss(uid: string, defs: Record<string, AnimationDef>): string {
  let out = '';
  for (const d of Object.values(defs)) {
    out += `@keyframes ${animName(uid, d.name)}{`;
    for (const k of d.keyframes) {
      const p = k.props; const decl: string[] = [];
      if (p.opacity !== undefined) decl.push(`opacity:${n2(p.opacity)}`);
      if (p.scale !== undefined || p.rotate !== undefined || p.dx !== undefined || p.dy !== undefined) decl.push(`transform:translate(${n2(p.dx ?? 0)}px,${n2(p.dy ?? 0)}px) rotate(${n2(p.rotate ?? 0)}deg) scale(${n2(p.scale ?? 1)})`);
      if (p.bg !== undefined) decl.push(`background-color:${css(p.bg)}`);
      if (p.border !== undefined) decl.push(`border-color:${css(p.border)}`);
      if (p.w !== undefined) decl.push(`width:${n2(p.w)}px`);
      if (p.h !== undefined) decl.push(`height:${n2(p.h)}px`);
      out += `${n2(k.offset)}%{${decl.join(';')}}`;
    }
    out += '}';
  }
  return out;
}
const animName = (uid: string, name: string) => `nmd-${uid}-${name.replace(/[^\w-]/g, '')}`;
const iter = (d: AnimationDef) => (d.repeat === 'infinite' ? 'infinite' : String(Math.min(1000, Math.max(1, Math.trunc(d.repeat)))));
function animShorthand(uid: string, d: AnimationDef): string {
  const dir = DIR.has(d.direction) ? d.direction : 'normal', fill = FILL.has(d.fill) ? d.fill : 'none';
  return `${animName(uid, d.name)} ${Math.round(d.duration)}ms ${ease(d.easing)} ${Math.round(d.delay)}ms ${iter(d)} ${dir} ${fill}`;
}

/** Document-level `<style>` with the keyframes of every `@animation` (names are prefixed per document: no clashes, no global style). */
export function AnimationStyles({ ctx }: { ctx: RenderContext }) {
  useLive(ctx);
  const defs = ctx.animations?.();
  const text = defs && Object.keys(defs).length ? keyframesCss(ctx.uid ?? 'd', defs) : '';
  return text ? <style data-nmd-keyframes="">{text}</style> : null;
}

/**
 * Wrapper for the universal props. It exists whenever one of them is written in the source (static), so toggling
 * `visible` never changes the React tree shape: hidden components stay mounted and keep their state and focus.
 */
export function Decorated({ deco, sx, ctx, id, events, children }: { deco?: Deco; sx?: Sx; ctx: RenderContext; id?: string; events?: Record<string, EventHandler>; children: ReactNode }) {
  deco ??= NO_DECO;
  useGate(ctx);
  const motion = deco.transition !== undefined || deco.animate !== undefined || deco.delay !== undefined;
  useLive(ctx, motion);
  const moving = deco.scale !== undefined || deco.rotate !== undefined || deco.dx !== undefined || deco.dy !== undefined || deco.skew !== undefined;
  const box = sx?.box;
  // sized wrapper: the visible element inside it fills the declared size, so size and appearance describe ONE box (see theme.css)
  const sizedW = box?.width !== undefined || box?.minWidth !== undefined || box?.maxWidth !== undefined, sizedH = box?.height !== undefined || box?.minHeight !== undefined || box?.maxHeight !== undefined;
  const grows = (box?.flexGrow !== undefined && Number(box.flexGrow) > 0) || box?.aspectRatio !== undefined;   // `grow` makes the wrapper larger than its content: the visible element must fill it too
  const boxed = deco.opacity !== undefined || moving || deco.animate !== undefined || !!box;
  const style: CSSProperties = {};
  if (!boxed) style.display = 'contents';
  else {
    if (box) Object.assign(style, box);
    if (deco.opacity !== undefined) style.opacity = deco.opacity;
    if (moving) style.transform = `translate(${n2(deco.dx ?? 0)}px, ${n2(deco.dy ?? 0)}px) rotate(${n2(deco.rotate ?? 0)}deg) ${deco.skew !== undefined ? `skewX(${n2(deco.skew)}deg) ` : ''}scale(${n2(deco.scale ?? 1)})`;
    if (moving && deco.origin) style.transformOrigin = deco.origin;
  }
  const allowed = !ctx.gate || ctx.gate.can('animation');
  const calm = reducedMotion();
  // transitions: reactive changes of typed props animate for `transition` ms
  const trOk = !!(deco.transition && deco.transition > 0 && allowed && !calm);
  if (boxed && trOk) {
    const props: string[] = [];
    if (deco.opacity !== undefined) props.push('opacity');
    if (moving) props.push('transform');
    if (box?.width !== undefined) props.push('width');
    if (box?.height !== undefined) props.push('height');
    if (props.length) style.transition = props.map((p) => `${p} ${Math.round(deco.transition!)}ms ${ease(deco.ease)} ${Math.round(deco.delay ?? 0)}ms`).join(', ');
  }
  const cls = useStyleClass(ctx, sx, trOk ? selfTransition(sx?.self, deco.transition!, ease(deco.ease), deco.delay ?? 0) : undefined);
  // keyframe animation by name
  const name = deco.animate && deco.animate !== 'none' ? deco.animate : undefined;
  const def = name ? own(ctx.animations?.(), name) : undefined;
  const builtin = name && !def && BUILTIN.has(name) ? name : undefined;
  const infinite = def?.repeat === 'infinite' || (builtin !== undefined && builtin !== 'draw');
  const want = !!(name && (def || builtin)) && allowed && !calm && (!infinite || !ctx.gate || ctx.gate.can('animation', { resource: 'infinite' }));
  const [leased, setLeased] = useState(false);
  useEffect(() => {
    if (!want) { setLeased(false); return; }
    const l = ctx.acquireAnimation ? ctx.acquireAnimation() : { release: () => undefined };
    if (!l) { setLeased(false); return; }
    setLeased(true);
    return () => { l.release(); setLeased(false); };
  }, [want, ctx]);
  const run = want && leased;
  if (run && def) style.animation = animShorthand(ctx.uid ?? 'd', def);
  const hidden = deco.visible === false;
  if (hidden) { style.display = 'none'; }
  const ev = (k: string) => events?.[k];
  const fire = (k: string, e: RAnimationEvent) => { const h = ev(k); if (h && e.target === e.currentTarget) { const raw = rawUiEvent({ type: k, id, animation: name }); if (ctx.withOrigin) ctx.withOrigin('animation', () => h(raw)); else h(raw); } };
  const ref = useRef<HTMLDivElement>(null);
  const confine = moving || deco.animate !== undefined || !!sx?.box || sx?.self?.boxShadow !== undefined || sx?.self?.outlineColor !== undefined || !!sx?.states;
  useLayoutEffect(() => { if (confine) confineMotion(ref.current); }, [confine]);
  useEffect(() => {
    const el = ref.current;
    if (!el || !ev('animationCancel')) return;
    const on = (e: Event) => { if (e.target === el) { const h = ev('animationCancel'); const raw = rawUiEvent({ type: 'animationCancel', id, animation: name }); if (h) { if (ctx.withOrigin) ctx.withOrigin('animation', () => h(raw)); else h(raw); } } };
    el.addEventListener('animationcancel', on);
    return () => el.removeEventListener('animationcancel', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, name]);
  return <div ref={ref} style={style} hidden={hidden} title={deco.tooltip} className={(cls ?? "") + (run && builtin ? ` nmd-anim-${builtin}` : "") || undefined} data-nmd-deco="" data-nmd-sized-w={sizedW && box?.width !== undefined && box.width !== 'auto' || undefined} data-nmd-sized-h={sizedH && box?.height !== undefined && box.height !== 'auto' || undefined} data-nmd-fill={sizedW || sizedH || grows || undefined} data-nmd-animated={run || undefined}
    onAnimationStart={ev('animationStart') ? (e) => fire('animationStart', e) : undefined} onAnimationEnd={ev('animationEnd') ? (e) => fire('animationEnd', e) : undefined}
    onAnimationIteration={ev('animationIteration') ? (e) => fire('animationIteration', e) : undefined}>{children}</div>;
}

// ------------------------------------------------------------------------------------------------ @timeline
type Step = { target: string; frames: Keyframe[]; duration: number; start: number; easing: string };
const pair = (v: unknown, lo: number, hi: number): [number, number] | null => (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x)) ? [Math.min(hi, Math.max(lo, v[0] as number)), Math.min(hi, Math.max(lo, v[1] as number))] : null);
function frames(p: Record<string, unknown>): Keyframe[] | null {
  const op = pair(p.opacity, 0, 1), sc = pair(p.scale, 0, 4), ro = pair(p.rotate, -3600, 3600), dx = pair(p.dx, -300, 300), dy = pair(p.dy, -300, 300);
  if (!op && !sc && !ro && !dx && !dy) return null;
  const at = (i: 0 | 1): Keyframe => { const f: Keyframe = {}; if (op) f.opacity = op[i]; if (sc || ro || dx || dy) f.transform = `translate(${n2(dx?.[i] ?? 0)}px, ${n2(dy?.[i] ?? 0)}px) rotate(${n2(ro?.[i] ?? 0)}deg) scale(${n2(sc?.[i] ?? 1)})`; return f; };
  return [at(0), at(1)];
}
/** Sequence/parallel layout is computed from the validated numbers (no timers: every step starts with its own delay). */
export function planTimeline(node: RElement): { steps: Step[]; total: number } {
  const steps: Step[] = [];
  let t = 0;
  const one = (c: RElement, at: number): number => {
    const f = frames(c.props); const target = typeof c.props.target === 'string' ? c.props.target : '';
    const dur = Math.min(60_000, Math.max(16, Number(c.props.duration) || 300)), delay = Math.min(10_000, Math.max(0, Number(c.props.delay) || 0));
    if (!f || !/^[\w.-]{1,64}$/.test(target) || steps.length >= 50) return at;
    const start = at + delay;
    steps.push({ target, frames: f, duration: dur, start, easing: ease(c.props.easing) });
    return start + dur;
  };
  for (const c of node.children) {
    if (c.type !== 'element') continue;
    if (c.name === 'animate') t = one(c, t);
    else if (c.name === 'parallel') { let end = t; for (const k of c.children) if (k.type === 'element' && k.name === 'animate') end = Math.max(end, one(k, t)); t = end; }
  }
  return { steps, total: t };
}

export function Timeline({ node, ctx }: { node: RElement; ctx: RenderContext }) {
  useGate(ctx); useLive(ctx);
  const host = useRef<HTMLSpanElement>(null);
  const allowed = !ctx.gate || ctx.gate.can('animation');
  const play = node.props.play !== false && allowed && !reducedMotion() && !(ctx.suspended?.());
  const repeat = Math.min(100, Math.max(1, Math.trunc(Number(node.props.repeat) || 1)));
  const sig = JSON.stringify([play, repeat, node.children.map((c) => c.type === 'element' ? [c.name, c.props, c.children.map((k) => k.type === 'element' ? k.props : null)] : null)]);
  const done = typeof node.props.done === 'function' ? (node.props.done as EventHandler) : undefined;
  const doneRef = useRef(done); doneRef.current = done;
  useEffect(() => {
    if (!play) return;
    const root = host.current?.closest('.nmd-root');
    if (!root) return;
    const lease = ctx.acquireAnimation ? ctx.acquireAnimation() : { release: () => undefined };
    if (!lease) return;
    const { steps, total } = planTimeline(node);
    const anims: Animation[] = [];
    const targets = new Map<string, Element | null>();
    outer: for (let r = 0; r < repeat; r++) {
      for (const s of steps) {
        if (anims.length >= 200) break outer;
        if (!targets.has(s.target)) targets.set(s.target, root.querySelector(`[data-nmd-id="${s.target}"]`)?.firstElementChild ?? null);   // only inside this document's own root
        const el = targets.get(s.target);
        if (el?.animate) confineMotion(el);
        if (el?.animate) anims.push(el.animate(s.frames, { duration: s.duration, delay: r * total + s.start, easing: s.easing, fill: 'both' }));
      }
    }
    let cancelled = false;
    Promise.all(anims.map((a) => a.finished.catch(() => null))).then(() => {
      if (cancelled || !anims.length || !doneRef.current) return;
      const h = doneRef.current; const raw = rawUiEvent({ type: 'animationEnd', id: node.id, animation: String(node.props.name ?? '') });
      if (ctx.withOrigin) ctx.withOrigin('animation', () => h(raw)); else h(raw);
    });
    return () => { cancelled = true; anims.forEach((a) => { try { a.cancel(); } catch { /* already finished */ } }); lease.release(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  return <span ref={host} hidden data-nmd-timeline="" />;
}
