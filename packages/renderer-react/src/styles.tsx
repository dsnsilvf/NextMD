import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { safeDecl, styleRules, type Bag, type Sx } from '@nextmd/core';
import type { RenderContext } from './components';

/**
 * Per-view registry of generated style rules. A rule is created from validated declarations only (see core/style.ts), named with a counter-based
 * class (never from document text), scoped to this view's root, deduplicated by content, bounded in size and released when no element uses it.
 */
export class StyleRegistry {
  private rules = new Map<string, { cls: string; css: string[]; refs: number; committed: boolean }>();
  private byClass = new Map<string, string>();
  private n = 0;
  private version = 0;
  private listeners = new Set<() => void>();
  private gcQueued = false;
  denied = 0;
  constructor(private readonly prefix: string, readonly max = 1200) {}
  get size(): number { return this.rules.size; }
  /** Class for these declarations, creating the rule if needed. undefined when the per-view limit is reached (the element renders with its defaults). */
  ensure(sx: Sx, transition?: string): string | undefined {
    const self = sx.self || transition ? { ...sx.self, ...(transition ? { transition } : {}) } : undefined;
    if (!self && !sx.states) return undefined;
    const key = JSON.stringify([self, sx.states]);
    const hit = this.rules.get(key);
    if (hit) return hit.cls;
    if (this.rules.size >= this.max) { this.denied++; return undefined; }
    const cls = `${this.prefix}${(++this.n).toString(36)}`;
    const css = styleRules(cls, { self, states: sx.states });
    if (!css.length) return undefined;
    this.rules.set(key, { cls, css, refs: 0, committed: false });
    this.byClass.set(cls, key);
    this.bump();
    return cls;
  }
  retain(cls: string) { const e = this.rules.get(this.byClass.get(cls) ?? ''); if (e) { e.refs++; e.committed = true; } }
  release(cls: string) {
    const e = this.rules.get(this.byClass.get(cls) ?? ''); if (!e) return;
    e.refs--;
    if (e.refs <= 0 && !this.gcQueued) { this.gcQueued = true; queueMicrotask(() => { this.gcQueued = false; this.gc(); }); }
  }
  private gc() {
    let removed = false;
    for (const [k, e] of this.rules) if (e.committed && e.refs <= 0) { this.rules.delete(k); this.byClass.delete(e.cls); removed = true; }
    if (removed) this.bump();
  }
  clear() { this.rules.clear(); this.byClass.clear(); this.bump(); }
  private bump() { this.version++; for (const l of this.listeners) l(); }
  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getVersion = () => this.version;
  text(): string { let s = ''; for (const e of this.rules.values()) s += e.css.join('\n') + '\n'; return s; }
}

/** The one `<style>` a view may emit for document styles: its content is only rules produced by `styleRules`. */
export function StyleSheet({ ctx }: { ctx: RenderContext }) {
  const reg = ctx.styles;
  useSyncExternalStore(reg ? reg.subscribe : noop, reg ? reg.getVersion : zero, zero);
  const text = reg ? reg.text() : '';
  return text ? <style data-nmd-styles="">{text}</style> : null;
}
const noop = () => () => undefined;
const zero = () => 0;

/** Class for a component's `self` declarations and states (and a validated transition list). Retains the rule while the element is mounted. */
export function useStyleClass(ctx: RenderContext, sx: Sx | undefined, transition?: string): string | undefined {
  const reg = ctx.styles;
  const key = sx ? JSON.stringify([sx.self, sx.states, transition]) : '';
  const cls = useMemo(() => (reg && sx ? reg.ensure(sx, transition) : undefined), [reg, key]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!reg || !cls) return; reg.retain(cls); return () => reg.release(cls); }, [reg, cls]);
  return cls;
}

/** `transition` shorthand for the properties a style sets. Numbers and keywords only. */
const TRANSITIONABLE: Record<string, string> = { background: 'background', color: 'color', borderColor: 'border-color', borderRadius: 'border-radius', boxShadow: 'box-shadow', padding: 'padding', fontSize: 'font-size', borderWidth: 'border-width' };
export function selfTransition(self: Bag | undefined, ms: number, ease: string, delay: number): string | undefined {
  if (!self) return undefined;
  const props = Object.keys(self).filter((k) => Object.hasOwn(TRANSITIONABLE, k)).map((k) => TRANSITIONABLE[k]!);
  if (!props.length) return undefined;
  const v = props.map((p) => `${p} ${Math.round(ms)}ms ${ease} ${Math.round(delay)}ms`).join(', ');
  return safeDecl('transition', v) ? v : undefined;
}
