import type { RElement, RNode } from '@nextmd/core';

export interface A11yIssue { code: 'low-contrast' | 'button-name' | 'image-alt' | 'input-name' | 'tiny-text'; severity: 'warning' | 'error'; nodeKey: string; id?: string; component: string; message: string; ratio?: number; required?: number }
export interface A11yReport { issues: A11yIssue[]; checked: number; /** Only static colors can be checked; theme-token and gradient colors are skipped (reported in `skipped`). */ skipped: number }
export interface A11yOptions { minContrast?: number; largeTextContrast?: number; minTextPx?: number }

const NAMED: Record<string, string> = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', gray: '#808080', grey: '#808080', orange: '#ffa500', purple: '#800080', pink: '#ffc0cb', teal: '#008080', gold: '#ffd700', navy: '#000080', silver: '#c0c0c0', crimson: '#dc143c', indigo: '#4b0082', transparent: '' };
export function parseColor(c: unknown): [number, number, number] | undefined {
  if (typeof c !== 'string') return undefined;
  const s = c.trim().toLowerCase(), n = NAMED[s] ?? s;
  let m = /^#([0-9a-f]{3})$/.exec(n); if (m) return [...m[1]!].map((h) => parseInt(h + h, 16)) as [number, number, number];
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(n); if (m) return [parseInt(m[1]!.slice(0, 2), 16), parseInt(m[1]!.slice(2, 4), 16), parseInt(m[1]!.slice(4, 6), 16)];
  m = /^rgba?\(\s*(\d{1,3})[ ,]+(\d{1,3})[ ,]+(\d{1,3})/.exec(n); if (m) return [Math.min(255, +m[1]!), Math.min(255, +m[2]!), Math.min(255, +m[3]!)];
  return undefined;
}
const lum = ([r, g, b]: [number, number, number]) => { const f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
/** WCAG 2.x contrast ratio, 1..21. */
export function contrastRatio(a: [number, number, number], b: [number, number, number]): number { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }

/** Static accessibility diagnostics over the resolved tree. Evidence for authors/hosts; it does NOT establish WCAG conformance. */
export function accessibilityReport(nodes: RNode[], opts: A11yOptions = {}): A11yReport {
  const min = opts.minContrast ?? 4.5, large = opts.largeTextContrast ?? 3, minPx = opts.minTextPx ?? 10;
  const issues: A11yIssue[] = []; let checked = 0, skipped = 0;
  const walk = (ns: RNode[], bg: [number, number, number] | undefined, fg: [number, number, number] | undefined) => {
    for (const n of ns) {
      if (n.type !== 'element') continue;
      const e = n as RElement, sx = e.sx, bag = { ...(sx?.box ?? {}), ...(sx?.self ?? {}) } as Record<string, unknown>;
      const rawBg = bag.background ?? bag.backgroundColor, rawFg = bag.color;
      let nbg = bg, nfg = fg;
      if (rawBg !== undefined) { const p = parseColor(rawBg); if (p) nbg = p; else skipped++; }
      if (rawFg !== undefined) { const p = parseColor(rawFg); if (p) nfg = p; else skipped++; }
      if ((rawBg !== undefined || rawFg !== undefined) && nbg && nfg) {
        checked++;
        const r = contrastRatio(nbg, nfg), fs = typeof bag.fontSize === 'number' ? bag.fontSize : 16, isLarge = fs >= 24 || (fs >= 18.66 && Number(bag.fontWeight) >= 700), req = isLarge ? large : min;
        if (r < req) issues.push({ code: 'low-contrast', severity: 'warning', nodeKey: e.key, id: e.id, component: e.name, ratio: Math.round(r * 100) / 100, required: req, message: `${e.name}: contrast ${r.toFixed(2)}:1 is below ${req}:1` });
        if (typeof bag.fontSize === 'number' && bag.fontSize < minPx) issues.push({ code: 'tiny-text', severity: 'warning', nodeKey: e.key, id: e.id, component: e.name, message: `${e.name}: text smaller than ${minPx}px` });
      }
      const pr = e.props;
      if (e.name === 'button' && !pr.text && !pr.label && !pr.icon && !pr['aria-label'] && !pr.ariaLabel && !pr.tooltip) issues.push({ code: 'button-name', severity: 'error', nodeKey: e.key, id: e.id, component: 'button', message: 'button has no accessible name (text, label, icon+tooltip or aria-label)' });
      if (e.name === 'image' && !pr.alt && !pr.caption) issues.push({ code: 'image-alt', severity: 'warning', nodeKey: e.key, id: e.id, component: 'image', message: 'image has no alternative text' });
      if ((e.name === 'input' || e.name === 'textarea' || e.name === 'select') && !pr.label && !pr.text && !pr.placeholder && !pr['aria-label'] && !pr.ariaLabel) issues.push({ code: 'input-name', severity: 'error', nodeKey: e.key, id: e.id, component: e.name, message: `${e.name} has no label` });
      walk(e.children, nbg, nfg);
    }
  };
  walk(nodes, undefined, undefined);
  return { issues, checked, skipped };
}
