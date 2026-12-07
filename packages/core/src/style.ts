/**
 * NextMD style engine (Phase 2.5). Pure and renderer-independent.
 *
 * A document never writes CSS. It writes *typed style properties* (`bg`, `pad`, `rounded`, `shadow`…) that this module validates, clamps and
 * converts into canonical declarations (camelCase CSS property → string built only from numbers, keywords, palette colors and token
 * references). Renderers turn those declarations into inline styles or generated, instance-scoped rules; nothing here concatenates a
 * document-supplied string into CSS.
 *
 * Cascade, lowest to highest precedence (see docs/styling.md):
 *   defaults < host design system < surface theme < document theme < variant < named style < component properties < visual states
 * Security constraints are not a layer: protected tokens/properties are enforced when values are compiled and cannot be overridden.
 */
import { paletteColor, sanitizeColor } from './security';
import { nearest } from './suggest';
import type { ThemeSet } from './theme';

// ------------------------------------------------------------------------------------------------ visual states
export type VisualState = 'hover' | 'pressed' | 'focus' | 'focusVisible' | 'selected' | 'checked' | 'expanded' | 'active' | 'invalid' | 'dragging' | 'loading' | 'readonly' | 'disabled' | 'locked';
/** Precedence among simultaneous states: later wins (a disabled or locked component can never look "hovered"). */
export const STATE_ORDER: readonly VisualState[] = ['hover', 'focus', 'focusVisible', 'active', 'selected', 'checked', 'expanded', 'pressed', 'invalid', 'dragging', 'loading', 'readonly', 'disabled', 'locked'];
export const isVisualState = (s: string): s is VisualState => (STATE_ORDER as readonly string[]).includes(s);

// ------------------------------------------------------------------------------------------------ declarations
/** Canonical declarations: camelCase CSS property → value assembled from validated pieces only. */
export type Bag = Record<string, string | number>;
export interface Sx { box?: Bag; self?: Bag; states?: Partial<Record<VisualState, Bag>>; origins?: Record<string, string> }

export interface StyleCtx {
  /** Token name (`color.primary`, legacy `primary`) → CSS variable, when such a token exists. */
  tokenVar?(name: string): string | undefined;
  /** Font families the host allows beyond the generic ones. */
  fonts?: ReadonlySet<string>;
  /** Called for each rejected value (code, message). */
  warn?(code: string, message: string, hint?: string): void;
  /** Host-protected properties: ignored when written by a document. */
  protectedProps?: ReadonlySet<string>;
}
type Decl = [string, string];
type Parse = (v: unknown, c: StyleCtx) => Decl[] | string | undefined;   // string = error message, undefined = silently ignored (null/undefined value)

export interface StylePropDef {
  /** Canonical name; `aliases` are accepted too (short names for generation efficiency). */
  name: string; aliases?: string[];
  /** `box` properties belong to the component's outer box (layout participation); `self` to the component's own root element. */
  target: 'box' | 'self';
  type: string; doc: string; min?: number; max?: number; values?: readonly string[];
  animatable?: boolean;
  parse: Parse;
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const SP = (n: number) => `calc(${n} * var(--nmd-space, 4px))`;
const num = (v: unknown): number | undefined => (fin(v) ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : undefined);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const px = (n: number) => `${Math.round(n * 100) / 100}px`;

/** `12`, `"12px"`, `"50%"`, `"full"`, `"auto"`: a dimension. Numbers are pixels. */
function dim(v: unknown, lo: number, hi: number, allow: { full?: boolean; auto?: boolean; fit?: boolean; pct?: boolean } = {}): string | undefined {
  if (v === 'full' && allow.full) return '100%';
  if (v === 'auto' && allow.auto) return 'auto';
  if (v === 'fit' && (allow.fit ?? allow.full)) return 'fit-content';
  const n = num(v);
  if (n !== undefined) return px(clamp(n, lo, hi));
  if (typeof v === 'string') {
    const m = /^(-?\d{1,4}(?:\.\d+)?)(px|%)$/.exec(v.trim());
    if (m) { const x = Number(m[1]); return m[2] === '%' ? (allow.pct === false ? undefined : `${clamp(x, 0, 100)}%`) : px(clamp(x, lo, hi)); }
  }
  return undefined;
}
/** A spacing value: a number on the spacing scale (×`--nmd-space`) or an explicit `"12px"`. */
/** Offsets of positioned components: px or percent, bounded so a document cannot place something thousands of screens away. */
function inset(v: unknown): string | undefined {
  if (typeof v === 'string' && /^-?\d{1,4}(\.\d+)?%$/.test(v.trim())) return v.trim();
  const n = num(v); return n === undefined ? undefined : px(clamp(n, -2000, 4000));
}
function space(v: unknown, lo = 0, hi = 24, c?: StyleCtx): string | undefined {
  if (typeof v === 'string' && c?.tokenVar) { const tv = c.tokenVar(v.trim()); if (tv) return `var(${tv})`; }
  const n = num(v);
  if (n !== undefined) return SP(clamp(n, lo, hi));
  if (typeof v === 'string') { const m = /^(-?\d{1,3}(?:\.\d+)?)px$/.exec(v.trim()); if (m) return px(clamp(Number(m[1]), lo * 4, hi * 4)); }
  return undefined;
}
function edges(v: unknown, lo: number, hi: number, c?: StyleCtx): string | undefined {
  const xs = Array.isArray(v) ? v : [v];
  if (xs.length < 1 || xs.length > 4) return undefined;
  const parts = xs.map((x) => space(x, lo, hi, c));
  return parts.some((p) => p === undefined) ? undefined : parts.join(' ');
}
function color(v: unknown, c: StyleCtx): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (t === 'none' || t === 'transparent') return 'transparent';
  const tv = c.tokenVar?.(t);
  if (tv) return `var(${tv})`;
  const s = sanitizeColor(t);
  return s ? paletteColor(s) : undefined;
}
const kw = (css: string, map: Record<string, string>): Parse => (v) => (typeof v === 'string' && Object.hasOwn(map, v) ? [[css, map[v]!]] : `must be one of: ${Object.keys(map).join(', ')}`);
const same = (css: string, ...vals: string[]): Parse => kw(css, Object.fromEntries(vals.map((x) => [x, x])));
const range = (css: string, lo: number, hi: number, fmt: (n: number) => string = String): Parse => (v) => { const n = num(v); return n === undefined ? `must be a number between ${lo} and ${hi}` : [[css, fmt(clamp(n, lo, hi))]]; };

/** The value produced by the language functions `gradient(angle, c1, c2…)` and `radial(c1, c2…)` (colors are sanitized again here). */
export interface Gradient { type: 'gradient'; kind: 'linear' | 'radial'; stops: string[]; angle: number }
export const isGradient = (v: unknown): v is Gradient => !!v && typeof v === 'object' && (v as Gradient).type === 'gradient';
function gradientCss(g: Gradient, c: StyleCtx): string | undefined {
  if (!Array.isArray(g.stops) || g.stops.length < 2 || g.stops.length > 8) return undefined;
  const stops: string[] = [];
  for (const s of g.stops) { const col = color(s, c); if (!col) return undefined; stops.push(col); }
  return g.kind === 'radial' ? `radial-gradient(circle, ${stops.join(', ')})` : `linear-gradient(${fin(g.angle) ? clamp(g.angle, -3600, 3600) : 180}deg, ${stops.join(', ')})`;
}

const SHADOWS: Record<string, string> = {
  none: 'none', sm: '0 1px 2px rgb(0 0 0 / .12)', md: '0 4px 12px rgb(0 0 0 / .16)', lg: '0 12px 28px rgb(0 0 0 / .22)', xl: '0 20px 40px rgb(0 0 0 / .28)',
  glow: '0 0 14px color-mix(in srgb, var(--nmd-accent) 70%, transparent)', inset: 'inset 0 2px 6px rgb(0 0 0 / .25)',
};
const FONTS: Record<string, string> = {
  sans: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif', serif: 'ui-serif, Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', system: 'system-ui, sans-serif',
};
const CURSORS = ['default', 'pointer', 'text', 'move', 'grab', 'grabbing', 'not-allowed', 'help', 'crosshair', 'zoom-in', 'zoom-out', 'wait', 'progress'];
const FLEX_ALIGN: Record<string, string> = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch', baseline: 'baseline' };
const FLEX_JUSTIFY: Record<string, string> = { start: 'flex-start', center: 'center', end: 'flex-end', between: 'space-between', around: 'space-around', evenly: 'space-evenly' };
const WEIGHTS: Record<string, number> = { thin: 100, light: 300, normal: 400, medium: 500, semibold: 600, bold: 700, black: 900 };

const def = (name: string, target: 'box' | 'self', type: string, doc: string, parse: Parse, extra: Partial<StylePropDef> = {}): StylePropDef => ({ name, target, type, doc, parse, ...extra });

const NO_CSS_UNITS = ' (CSS units like vh/vw/rem are not supported; use "full", "100%" or px)';
export const STYLE_PROP_LIST: StylePropDef[] = [
  // ---- size / box participation (outer box)
  def('w', 'box', 'length', 'Width: px, "50%", "full", "auto" or "fit".', (v) => { const d = dim(v, 0, 4000, { full: true, auto: true }); return d ? [['width', d]] : `must be px (0–4000), a percentage, "full", "auto" or "fit"${NO_CSS_UNITS}`; }, { animatable: true }),
  def('h', 'box', 'length', 'Height: px, "50%", "full", "auto" or "fit".', (v) => { const d = dim(v, 0, 4000, { full: true, auto: true }); return d ? [['height', d]] : `must be px (0–4000), a percentage, "full", "auto" or "fit"${NO_CSS_UNITS}`; }, { animatable: true }),
  def('minw', 'box', 'length', 'Minimum width: px, "50%" or "full".', (v) => { const d = dim(v, 0, 4000, { full: true, fit: false }); return d ? [['minWidth', d]] : `must be px (0–4000), a percentage or "full"${NO_CSS_UNITS}`; }),
  def('maxw', 'box', 'length', 'Maximum width: px, "50%", "full" or "fit".', (v) => { const d = dim(v, 0, 4000, { full: true }); return d ? [['maxWidth', d]] : `must be px (0–4000), a percentage, "full" or "fit"${NO_CSS_UNITS}`; }),
  def('minh', 'box', 'length', 'Minimum height: px, "50%" or "full".', (v) => { const d = dim(v, 0, 4000, { full: true, fit: false }); return d ? [['minHeight', d]] : `must be px (0–4000), a percentage or "full"${NO_CSS_UNITS}`; }),
  def('maxh', 'box', 'length', 'Maximum height: px, "50%", "full" or "fit".', (v) => { const d = dim(v, 0, 4000, { full: true }); return d ? [['maxHeight', d]] : `must be px (0–4000), a percentage, "full" or "fit"${NO_CSS_UNITS}`; }),
  def('ratio', 'box', 'ratio', 'Aspect ratio: 1.5 or "16/9".', (v) => { if (typeof v === 'string' && /^\d{1,3}(\.\d+)?\s*\/\s*\d{1,3}(\.\d+)?$/.test(v.trim())) return [['aspectRatio', v.replace(/\s+/g, '')]]; const n = num(v); return n !== undefined && n > 0.05 && n < 20 ? [['aspectRatio', String(n)]] : 'must be a number (0.05–20) or "w/h"'; }),
  def('m', 'box', 'spacing', 'Margin on the spacing scale: one value, [vertical, horizontal] or [top, right, bottom, left].', (v, c) => { const e = edges(v, -12, 24, c); return e ? [['margin', e]] : 'must be 1–4 numbers on the spacing scale'; }, { aliases: ['margin'] }),
  def('mt', 'box', 'spacing', 'Top margin.', (v, c) => { const s = space(v, -12, 24, c); return s ? [['marginTop', s]] : 'must be a spacing number'; }),
  def('mr', 'box', 'spacing', 'Right margin.', (v, c) => { const s = space(v, -12, 24, c); return s ? [['marginRight', s]] : 'must be a spacing number'; }),
  def('mb', 'box', 'spacing', 'Bottom margin.', (v, c) => { const s = space(v, -12, 24, c); return s ? [['marginBottom', s]] : 'must be a spacing number'; }),
  def('ml', 'box', 'spacing', 'Left margin.', (v, c) => { const s = space(v, -12, 24, c); return s ? [['marginLeft', s]] : 'must be a spacing number'; }),
  def('grow', 'box', 'number', 'Flex grow (0–10). A growing item may shrink below its content (min-size 0), so scroll regions inside it scroll.', range('flexGrow', 0, 10)),
  def('shrink', 'box', 'number', 'Flex shrink (0–10).', range('flexShrink', 0, 10)),
  def('basis', 'box', 'length', 'Flex basis.', (v) => { const d = dim(v, 0, 4000, { auto: true }); return d ? [['flexBasis', d]] : 'must be px, a percentage or "auto"'; }),
  def('place', 'box', 'enum', 'Alignment of this component inside its parent (flex/grid): start | center | end | stretch.', kw('alignSelf', FLEX_ALIGN), { aliases: ['alignSelf'], values: Object.keys(FLEX_ALIGN) }),
  def('order', 'box', 'int', 'Visual order among siblings (−20…20). Reading order is unchanged.', range('order', -20, 20, (n) => String(Math.round(n)))),
  def('z', 'box', 'int', 'Local layer (0–10) inside this message only; never above the host.', range('zIndex', 0, 10, (n) => String(Math.round(n)))),
  def('colspan', 'box', 'int', 'Grid columns spanned (1–24).', range('gridColumn', 1, 24, (n) => `span ${Math.round(n)}`)),
  def('rowspan', 'box', 'int', 'Grid rows spanned (1–24).', range('gridRow', 1, 24, (n) => `span ${Math.round(n)}`)),

  // ---- appearance (the component's own root element)
  def('bg', 'self', 'fill', 'Background: color, token, palette name or gradient (linear(...), radial(...)). `none` = transparent.', (v, c) => {
    if (isGradient(v)) { const g = gradientCss(v, c); return g ? [['background', g]] : 'invalid gradient (2–8 stops with valid colors)'; }
    const col = color(v, c); return col ? [['background', col]] : 'is not a valid color, token or gradient';
  }, { aliases: ['background'], animatable: true }),
  def('fg', 'self', 'color', 'Text color.', (v, c) => { const col = color(v, c); return col ? [['color', col]] : 'is not a valid color or token'; }, { aliases: ['textColor'], animatable: true }),
  def('border', 'self', 'color', 'Border color (adds a 1px border unless `bw` is given). `none` removes the border.', (v, c) => { if (v === 'none') return [['borderStyle', 'none']]; const col = color(v, c); return col ? [['borderColor', col], ['borderStyle', 'solid'], ['borderWidth', '1px']] : 'is not a valid color or token'; }, { animatable: true }),
  def('bw', 'self', 'number', 'Border width in px (0–16).', range('borderWidth', 0, 16, px), { animatable: true }),
  def('bstyle', 'self', 'enum', 'Border style.', same('borderStyle', 'solid', 'dashed', 'dotted', 'none'), { values: ['solid', 'dashed', 'dotted', 'none'] }),
  def('bt', 'self', 'number', 'Top border width in px.', range('borderTopWidth', 0, 16, px)),
  def('br', 'self', 'number', 'Right border width in px.', range('borderRightWidth', 0, 16, px)),
  def('bb', 'self', 'number', 'Bottom border width in px.', range('borderBottomWidth', 0, 16, px)),
  def('bl', 'self', 'number', 'Left border width in px.', range('borderLeftWidth', 0, 16, px)),
  def('rounded', 'self', 'radius', 'Corner radius: none | sm | md | lg | full, or px (0–999), or a radius token.', (v, c) => {
    const E: Record<string, string> = { none: '0', sm: '4px', md: '8px', lg: '16px', full: '9999px' };
    if (typeof v === 'string' && Object.hasOwn(E, v)) return [['borderRadius', E[v]!]];
    if (typeof v === 'string') { const tv = c.tokenVar?.(v); if (tv) return [['borderRadius', `var(${tv})`]]; }
    if (Array.isArray(v) && v.length === 4) {     // per corner: [top-left, top-right, bottom-right, bottom-left]
      const one = (x: unknown): string | undefined => (typeof x === 'string' && Object.hasOwn(E, x) ? E[x]! : num(x) !== undefined ? px(clamp(num(x)!, 0, 999)) : undefined);
      const parts = v.map(one);
      return parts.every((x) => x !== undefined) ? [['borderRadius', parts.join(' ')]] : 'each of the four corners must be none|sm|md|lg|full or px';
    }
    const n = num(v); return n !== undefined ? [['borderRadius', px(clamp(n, 0, 999))]] : 'must be none|sm|md|lg|full, px, a radius token or [top-left, top-right, bottom-right, bottom-left]';
  }, { aliases: ['radius'], animatable: true }),
  def('shadow', 'self', 'shadow', 'Shadow: none | sm | md | lg | xl | glow | inset, a shadow token, or [x, y, blur, color] / [x, y, blur, spread, color] (blur ≤ 64).', (v, c) => {
    if (typeof v === 'string' && Object.hasOwn(SHADOWS, v)) return [['boxShadow', SHADOWS[v]!]];
    if (typeof v === 'string') { const tv = c.tokenVar?.(v); if (tv) return [['boxShadow', `var(${tv})`]]; }
    // one layer: [x, y, blur, (spread,) color] or ["inset", x, y, blur, (spread,) color]; several layers: a list of layers (≤ 4).
    const layer = (l: unknown): string | undefined => {
      if (!Array.isArray(l)) return undefined; const inset = l[0] === 'inset', a = inset ? l.slice(1) : l;
      if (a.length !== 4 && a.length !== 5) return undefined;
      const [x, y, b] = a.map(num); const sp = a.length === 5 ? num(a[3]) : 0; const col = color(a[a.length - 1], c);
      if (x === undefined || y === undefined || b === undefined || sp === undefined || !col) return undefined;
      return `${inset ? 'inset ' : ''}${px(clamp(x, -64, 64))} ${px(clamp(y, -64, 64))} ${px(clamp(b, 0, 64))} ${px(clamp(sp, -32, 32))} ${col}`;
    };
    if (Array.isArray(v) && v.length > 0) {
      const layers = Array.isArray(v[0]) ? v : [v];
      if (layers.length <= 4) { const out = layers.map(layer); if (out.every((x) => x !== undefined)) return [['boxShadow', out.join(', ')]]; }
      return 'must be [x, y, blur, (spread,) color] ("inset" first = inner) or ≤ 4 such layers';
    }
    return 'must be none|sm|md|lg|xl|glow|inset, a token or [x, y, blur, color]';
  }, { animatable: true }),
  def('outline', 'self', 'color', 'Outline color (does not replace the mandatory focus indicator).', (v, c) => { const col = color(v, c); return col ? [['outlineColor', col], ['outlineStyle', 'solid'], ['outlineWidth', '2px']] : 'is not a valid color or token'; }),
  def('pad', 'self', 'spacing', 'Padding on the spacing scale (×4px): one value, [vertical, horizontal] or [top, right, bottom, left].', (v, c) => { const e = edges(v, 0, 24, c); return e ? [['padding', e]] : 'must be 1–4 numbers on the spacing scale (0–24)'; }, { aliases: ['padding'], animatable: true }),
  def('pt', 'self', 'spacing', 'Top padding.', (v, c) => { const s = space(v, 0, 24, c); return s ? [['paddingTop', s]] : 'must be a spacing number'; }),
  def('pr', 'self', 'spacing', 'Right padding.', (v, c) => { const s = space(v, 0, 24, c); return s ? [['paddingRight', s]] : 'must be a spacing number'; }),
  def('pb', 'self', 'spacing', 'Bottom padding.', (v, c) => { const s = space(v, 0, 24, c); return s ? [['paddingBottom', s]] : 'must be a spacing number'; }),
  def('pl', 'self', 'spacing', 'Left padding.', (v, c) => { const s = space(v, 0, 24, c); return s ? [['paddingLeft', s]] : 'must be a spacing number'; }),
  def('px', 'self', 'spacing', 'Horizontal padding (spacing scale, 0–24).', (v, c) => { const s = space(v, 0, 24, c); return s ? [['paddingLeft', s], ['paddingRight', s]] : 'must be a spacing number'; }),
  def('py', 'self', 'spacing', 'Vertical padding (spacing scale, 0–24).', (v, c) => { const s = space(v, 0, 24, c); return s ? [['paddingTop', s], ['paddingBottom', s]] : 'must be a spacing number'; }),
  def('gap', 'self', 'spacing', 'Gap between children (flex/grid), spacing scale.', (v, c) => { const s = space(v, 0, 16, c); return s ? [['gap', s]] : 'must be a spacing number (0–16)'; }),
  def('overflow', 'self', 'enum', 'visible | hidden | clip | auto | scroll.', same('overflow', 'visible', 'hidden', 'clip', 'auto', 'scroll'), { values: ['visible', 'hidden', 'clip', 'auto', 'scroll'] }),

  // ---- layout of the component's own children
  def('flex', 'self', 'enum', 'Lays children out with flexbox: row | column.', (v) => (v === 'row' || v === 'column' ? [['display', 'flex'], ['flexDirection', v]] : v === true ? [['display', 'flex']] : 'must be row, column or true'), { values: ['row', 'column'] }),
  def('items', 'self', 'enum', 'Cross-axis alignment of children: start | center | end | stretch | baseline.', kw('alignItems', FLEX_ALIGN), { values: Object.keys(FLEX_ALIGN) }),
  def('justify', 'self', 'enum', 'Main-axis distribution: start | center | end | between | around | evenly.', kw('justifyContent', FLEX_JUSTIFY), { values: Object.keys(FLEX_JUSTIFY) }),
  def('wrap', 'self', 'bool', 'Wrap flex children onto several lines.', (v) => (v === true || v === false || v === 'wrap' || v === 'nowrap' ? [['flexWrap', v === true || v === 'wrap' ? 'wrap' : 'nowrap']] : 'must be true or false')),
  def('tracks', 'self', 'list', 'Grid columns: a list like [1, 2, "200px", "auto"] (numbers are fr units, max 12).', (v) => {
    if (!Array.isArray(v) || v.length < 1 || v.length > 12) return 'must be a list of 1–12 tracks';
    const out: string[] = [];
    for (const t of v) { if (fin(t) && t > 0 && t <= 24) out.push(`${t}fr`); else if (typeof t === 'string' && /^(auto|\d{1,4}(\.\d+)?(px|fr|%))$/.test(t)) out.push(t); else return 'tracks are numbers (fr), "auto", "Npx", "Nfr" or "N%"'; }
    return [['display', 'grid'], ['gridTemplateColumns', out.join(' ')]];
  }),

  // ---- typography
  def('font', 'self', 'font', 'Font family: sans | serif | mono | system, a font token, or a family the host allows.', (v, c) => {
    if (typeof v !== 'string') return 'must be a font name';
    if (Object.hasOwn(FONTS, v)) return [['fontFamily', FONTS[v]!]];
    const tv = c.tokenVar?.(v); if (tv) return [['fontFamily', `var(${tv})`]];
    if (c.fonts?.has(v) && /^[A-Za-z0-9 _-]{1,40}$/.test(v)) return [['fontFamily', `"${v}", ${FONTS.sans}`]];
    return `"${v.slice(0, 30)}" is not an allowed font`;
  }, { aliases: ['family'] }),
  def('fs', 'self', 'number', 'Font size in px (8–96).', range('fontSize', 8, 96, px), { aliases: ['textSize'], animatable: true }),
  def('weight', 'self', 'enum', 'Font weight: 100–900 or thin | light | normal | medium | semibold | bold | black.', (v) => { const n = typeof v === 'string' && Object.hasOwn(WEIGHTS, v) ? WEIGHTS[v] : num(v); return n === undefined ? 'must be 100–900 or a weight name' : [['fontWeight', String(clamp(Math.round(n / 100) * 100, 100, 900))]]; }),
  def('lh', 'self', 'number', 'Line height multiplier (0.8–3).', range('lineHeight', 0.8, 3)),
  def('ls', 'self', 'number', 'Letter spacing in px (−2…10).', range('letterSpacing', -2, 10, px)),
  def('ta', 'self', 'enum', 'Text alignment: left | center | right | justify.', same('textAlign', 'left', 'center', 'right', 'justify'), { values: ['left', 'center', 'right', 'justify'], aliases: ['textAlign'] }),
  def('decor', 'self', 'enum', 'Text decoration: none | underline | line-through | overline.', same('textDecorationLine', 'none', 'underline', 'line-through', 'overline'), { values: ['none', 'underline', 'line-through', 'overline'] }),
  def('truncate', 'self', 'bool', 'Single line, cut with an ellipsis.', (v) => (v === true ? [['overflow', 'hidden'], ['textOverflow', 'ellipsis'], ['whiteSpace', 'nowrap']] : v === false ? [] : 'must be true or false')),
  def('textwrap', 'self', 'enum', 'wrap | nowrap | balance | pretty.', same('textWrap', 'wrap', 'nowrap', 'balance', 'pretty'), { values: ['wrap', 'nowrap', 'balance', 'pretty'] }),
  def('tt', 'self', 'enum', 'Text transform: none | uppercase | lowercase | capitalize.', same('textTransform', 'none', 'uppercase', 'lowercase', 'capitalize'), { values: ['none', 'uppercase', 'lowercase', 'capitalize'] }),
  def('clamp', 'self', 'int', 'Line clamp: show at most N lines (1–12), then an ellipsis.', (v) => { const n = num(v); return n === undefined ? 'must be a whole number of lines (1–12)' : [['display', '-webkit-box'], ['WebkitBoxOrient', 'vertical'], ['WebkitLineClamp', String(Math.round(clamp(n, 1, 12)))], ['overflow', 'hidden']]; }),
  def('fblur', 'self', 'length', 'Blur filter in px (0–24). Costly effects are bounded.', (v) => { const n = num(v); return n === undefined ? 'must be px (0–24)' : [['filter', `blur(${px(clamp(n, 0, 24))})`]]; }),
  def('backdrop', 'self', 'length', 'Blur of what is behind the component, in px (0–16). Bounded because it is expensive.', (v) => { const n = num(v); return n === undefined ? 'must be px (0–16)' : [['backdropFilter', `blur(${px(clamp(n, 0, 16))})`]]; }),
  def('gapx', 'self', 'spacing', 'Horizontal gap between children (spacing scale).', (v, c) => { const x = space(v, 0, 24, c); return x ? [['columnGap', x]] : 'must be a spacing number'; }),
  def('gapy', 'self', 'spacing', 'Vertical gap between children (spacing scale).', (v, c) => { const x = space(v, 0, 24, c); return x ? [['rowGap', x]] : 'must be a spacing number'; }),
  def('mx', 'box', 'spacing', 'Horizontal margin: spacing scale or "auto" (centres a sized component).', (v, c) => { if (v === 'auto') return [['marginLeft', 'auto'], ['marginRight', 'auto']]; const x = space(v, -12, 24, c); return x ? [['marginLeft', x], ['marginRight', x]] : 'must be "auto" or a spacing number'; }),
  def('my', 'box', 'spacing', 'Vertical margin: spacing scale or "auto".', (v, c) => { if (v === 'auto') return [['marginTop', 'auto'], ['marginBottom', 'auto']]; const x = space(v, -12, 24, c); return x ? [['marginTop', x], ['marginBottom', x]] : 'must be "auto" or a spacing number'; }),
  def('pos', 'box', 'enum', 'Positioning: relative | absolute | sticky. `absolute` is placed against the nearest positioned ancestor and never leaves the document surface; there is no `fixed`.', same('position', 'relative', 'absolute', 'sticky'), { values: ['relative', 'absolute', 'sticky'] }),
  def('top', 'box', 'length', 'Offset from the top edge (px or %, −2000…4000). Use with `pos`.', (v) => { const d = inset(v); return d ? [['top', d]] : 'must be px or a percentage'; }),
  def('right', 'box', 'length', 'Offset from the right edge (px or %). Use with `pos`.', (v) => { const d = inset(v); return d ? [['right', d]] : 'must be px or a percentage'; }),
  def('bottom', 'box', 'length', 'Offset from the bottom edge (px or %). Use with `pos`.', (v) => { const d = inset(v); return d ? [['bottom', d]] : 'must be px or a percentage'; }),
  def('left', 'box', 'length', 'Offset from the left edge (px or %). Use with `pos`.', (v) => { const d = inset(v); return d ? [['left', d]] : 'must be px or a percentage'; }),
  def('cursor', 'self', 'enum', 'Mouse cursor (allowlisted).', same('cursor', ...CURSORS), { values: CURSORS }),
];

/** A deterministic, valid alternative for the style values authors most often get wrong (never applied automatically). */
function valueHint(name: string, v: unknown): string | undefined {
  if (name === 'font' && typeof v === 'string') { const g = v.split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).reverse().find((x) => Object.hasOwn(FONTS, x)); return `A font is ONE name, not a CSS stack: ${g ? `use font=${g} (` : 'use sans, serif, mono or system ('}or a family the host allows)`; }
  if (name === 'flex') return 'flex takes row, column or true; leave it out for a normal block (flex=none is not a value)';
  return undefined;
}
const BY_NAME = new Map<string, StylePropDef>();
for (const d of STYLE_PROP_LIST) { BY_NAME.set(d.name, d); for (const a of d.aliases ?? []) BY_NAME.set(a, d); }
/** Style property definition by canonical name or alias. */
export const styleProp = (name: string): StylePropDef | undefined => BY_NAME.get(name);
export const isStyleProp = (name: string): boolean => BY_NAME.has(name);
export const canonicalStyleProp = (name: string): string | undefined => BY_NAME.get(name)?.name;

const CSS_NAME_RE = /^(?:Webkit|[a-z]+)(?:[A-Z][a-z]+)*$/;   // camelCase; the only vendor prefix is Webkit (line clamp)
const CSS_VALUE_RE = /^[\w\s.,%#()/+*:-]{1,240}$/;   // no quotes except in font stacks (see FONT_VALUE_RE), no ; { } < > \ @ !
const FONT_VALUE_RE = /^[\w\s.,"'/-]{1,240}$/;
/** Last line of defense before a declaration reaches a stylesheet or a style attribute. */
export function safeDecl(prop: string, value: string | number): boolean {
  if (!CSS_NAME_RE.test(prop)) return false;
  const v = String(value);
  return prop === 'fontFamily' ? FONT_VALUE_RE.test(v) || (v.startsWith('var(--nmd-t-') && CSS_VALUE_RE.test(v)) : CSS_VALUE_RE.test(v) && !/url\s*\(|expression|javascript|@import|\\/i.test(v);
}

export const cssName = (camel: string): string => camel.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

// ------------------------------------------------------------------------------------------------ compiling raw values
export interface Compiled { box: Bag; self: Bag; unknown: string[] }
/** Validates raw style values (already evaluated) into canonical declarations. Unknown names and bad values are reported, never applied. */
const MOTION_STYLE = new Set(['scale', 'rotate', 'skew', 'dx', 'dy', 'origin']);
export const ORIGIN_CSS: Record<string, string> = { center: 'center', top: 'top', bottom: 'bottom', left: 'left', right: 'right', 'top-left': 'top left', 'top-right': 'top right', 'bottom-left': 'bottom left', 'bottom-right': 'bottom right' };
export function compileProps(raw: Record<string, unknown>, c: StyleCtx): Compiled {
  const out: Compiled = { box: {}, self: {}, unknown: [] };
  for (const [name, v] of Object.entries(raw)) {
    if (v === undefined || v === null) continue;
    if (name === 'opacity') {   // allowed inside @style/@variant/states (the component-level `opacity=` prop is a motion prop handled by the renderer)
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      if (Number.isFinite(n) && n >= 0 && n <= 1) out.self.opacity = String(n); else c.warn?.('bad-style-value', 'opacity: must be a number between 0 and 1');
      continue;
    }
    if (MOTION_STYLE.has(name)) {   // transforms in states / @style / @theme: same bounds as the motion props, composed through the individual CSS transform properties
      const n = name === 'origin' ? 0 : num(v), o = typeof v === 'string' ? ORIGIN_CSS[v] : undefined;
      if (n === undefined || (name === 'origin' && !o)) c.warn?.('bad-style-value', `${name}: invalid`);
      else if (name === 'origin') out.self.transformOrigin = o!;
      else if (name === 'scale') out.self.scale = String(clamp(n, 0, 4));
      else if (name === 'rotate') out.self.rotate = `${clamp(n, -3600, 3600)}deg`;
      else if (name === 'skew') out.self.transform = `skewX(${clamp(n, -60, 60)}deg)`;
      else out.self.translate = `${px(clamp(num(raw.dx) ?? 0, -300, 300))} ${px(clamp(num(raw.dy) ?? 0, -300, 300))}`;
      continue;
    }
    const d = BY_NAME.get(name);
    if (!d) { out.unknown.push(name); continue; }
    if (c.protectedProps?.has(d.name)) { c.warn?.('protected-style', `"${d.name}" is protected by the host and was ignored`); continue; }
    const r = d.parse(v, c);
    if (r === undefined) continue;
    if (typeof r === 'string') { c.warn?.('bad-style-value', `${d.name}: ${r}`, (d.values && typeof v === 'string' ? ((m) => (m ? `Did you mean "${m}"?` : undefined))(nearest(v, d.values)) : undefined) ?? valueHint(d.name, v)); continue; }
    for (const [k, val] of r) {
      if (!safeDecl(k, val)) { c.warn?.('unsafe-style-value', `${d.name}: value rejected`); continue; }
      (d.target === 'box' ? out.box : out.self)[k] = val;
    }
  }
  // Flex-item defaults that make application layouts work without extra props (an explicit `shrink` / `minh` / `minw` always wins):
  const bx = out.box, fixed = (k: string) => /px$/.test(String(bx[k] ?? ''));   // only absolute sizes: relative ones (100%, 50%) must still be able to shrink
  if (!('shrink' in raw) && (fixed('width') || fixed('height'))) bx.flexShrink = '0';           // a declared size is honoured inside a row/column
  if (Number(bx.flexGrow) > 0) { if (!('minh' in raw)) bx.minHeight = '0px'; if (!('minw' in raw)) bx.minWidth = '0px'; }   // a growing item may shrink below its content
  return out;
}

// ------------------------------------------------------------------------------------------------ definitions, layers, cascade
/** A reusable bundle of style values (`@style`, `@variant`, component style inside a theme). Values are already evaluated. */
export interface StyleDef { props: Record<string, unknown>; states?: Partial<Record<VisualState, Record<string, unknown>>>; extends?: string[] }
/** A theme / design system: tokens plus component styles, named styles and variants. */
export interface ThemeDef {
  name: string;
  tokens: ThemeSet;
  components: Record<string, StyleDef>;
  styles: Record<string, StyleDef>;
  /** keys are `component.variant` */
  variants: Record<string, StyleDef>;
  breakpoints?: Record<string, number>;
}
export const emptyThemeDef = (name = ''): ThemeDef => ({ name, tokens: { base: {}, light: {}, dark: {} }, components: {}, styles: {}, variants: {} });
export type DesignMode = 'extend' | 'replace' | 'unstyled';

export interface Layer { origin: string; props?: Record<string, unknown>; states?: Partial<Record<VisualState, Record<string, unknown>>> }

/** Merges layers (later wins, per property) and compiles the result. With `trace`, records which layer each effective value came from. */
export function cascade(layers: Layer[], c: StyleCtx, opts: { trace?: boolean; supported?: ReadonlySet<VisualState> } = {}): Sx | undefined {
  const merged: Record<string, unknown> = {};
  const from: Record<string, string> = {};
  const states: Partial<Record<VisualState, Record<string, unknown>>> = {};
  let any = false;
  for (const l of layers) {
    if (l.props) for (const [k, v] of Object.entries(l.props)) { const cn = BY_NAME.get(k)?.name ?? k; merged[cn] = v; any = true; if (opts.trace) from[cn] = l.origin; }
    if (l.states) for (const [s, p] of Object.entries(l.states) as [VisualState, Record<string, unknown>][]) {
      if (opts.supported && !opts.supported.has(s)) { c.warn?.('state-unsupported', `this component does not support the "${s}" visual state`); continue; }
      const t = (states[s] ??= {});
      for (const [k, v] of Object.entries(p)) { const cn = BY_NAME.get(k)?.name ?? k; t[cn] = v; any = true; if (opts.trace) from[`${s}:${cn}`] = l.origin; }
    }
  }
  if (!any) return undefined;
  const bpHint = (u: string): string | undefined => { const m = /^(sm|md|lg)\.(.+)$/.exec(u); return m && isStyleProp(m[2]!) ? `Breakpoint prefixes (sm./md./lg.) work on component arguments (e.g. ${u}=...), not inside @style blocks — put "${u}" directly on the component, or use "${m[2]}" here` : undefined; };
  const base = compileProps(merged, c);
  for (const u of base.unknown) c.warn?.('unknown-style-prop', `Unknown style property "${u}"`, bpHint(u));
  const sx: Sx = {};
  if (Object.keys(base.box).length) sx.box = base.box;
  if (Object.keys(base.self).length) sx.self = base.self;
  for (const s of STATE_ORDER) {
    const raw = states[s]; if (!raw) continue;
    const cs = compileProps(raw, c);
    for (const u of cs.unknown) c.warn?.('unknown-style-prop', `Unknown style property "${u}"`, bpHint(u));
    // state blocks style the component itself (a box-level state would let a document move things around on hover)
    if (Object.keys(cs.self).length) (sx.states ??= {})[s] = cs.self;
  }
  if (opts.trace) sx.origins = from;
  return sx.box || sx.self || sx.states ? sx : undefined;
}

// ------------------------------------------------------------------------------------------------ generated rules
/** CSS selector fragments for each visual state, relative to the component's root element (`R`). `:has()` reaches inner controls. */
const STATE_SEL: Record<VisualState, (R: string) => string> = {
  hover: (R) => `${R}:hover:not(:disabled):not([aria-disabled="true"])`,
  pressed: (R) => `${R}:active:not(:disabled):not([aria-disabled="true"]), ${R}[aria-pressed="true"], ${R}[data-pressed]`,
  focus: (R) => `${R}:focus-within`,
  focusVisible: (R) => `${R}:has(:focus-visible), ${R}:focus-visible`,
  selected: (R) => `${R}[aria-selected="true"], ${R}[data-selected], ${R}:has([aria-selected="true"])`,
  checked: (R) => `${R}:checked, ${R}[aria-checked="true"], ${R}:has(:checked)`,
  expanded: (R) => `${R}[aria-expanded="true"], ${R}[open], ${R}:has([aria-expanded="true"])`,
  active: (R) => `${R}[aria-current], ${R}[data-active]`,
  invalid: (R) => `${R}[aria-invalid="true"], ${R}:has([aria-invalid="true"])`,
  dragging: (R) => `${R}[data-nmd-dragging]`,
  loading: (R) => `${R}[aria-busy="true"], ${R}[data-loading]`,
  readonly: (R) => `${R}[readonly], ${R}[aria-readonly="true"]`,
  disabled: (R) => `${R}:disabled, ${R}[aria-disabled="true"], ${R}[data-disabled]`,
  locked: (R) => `${R}`,
};
const decls = (b: Bag): string => Object.entries(b).filter(([k, v]) => safeDecl(k, v)).map(([k, v]) => `${cssName(k)}:${v}`).join(';');

/**
 * CSS rules for a component's `self` declarations and states, scoped by `cls` (a generated class: `[a-z0-9-]+`). The component root is reached through up to
 * three pass-through wrappers (`data-nmd-pass`: event boundary, theme scope, id marker). Specificity is raised above utility classes so a document style
 * overrides renderer defaults, but never `!important`, and the locked/disabled indicators of the renderer keep their own `!important`.
 */
export function styleRules(cls: string, sx: Sx, rootSel = '.nmd-root'): string[] {
  if (!/^[a-z][a-z0-9-]{0,40}$/.test(cls)) return [];
  const rules: string[] = [];
  const roots = (suffix: string): string => {
    const base = `${rootSel} .${cls}.${cls}`;
    const bodies = [`> :not([data-nmd-pass])`, `> [data-nmd-pass] > :not([data-nmd-pass])`, `> [data-nmd-pass] > [data-nmd-pass] > :not([data-nmd-pass])`, `> [data-nmd-pass] > [data-nmd-pass] > [data-nmd-pass] > :not([data-nmd-pass])`];
    return bodies.map((b) => `${base} ${b}${suffix}`).join(',');
  };
  if (sx.self && Object.keys(sx.self).length) { const d = decls(sx.self); if (d) rules.push(`${roots('')}{${d}}`); }
  for (const s of STATE_ORDER) {
    const b = sx.states?.[s]; if (!b) continue;
    const d = decls(b); if (!d) continue;
    const bodies = [`> :not([data-nmd-pass])`, `> [data-nmd-pass] > :not([data-nmd-pass])`, `> [data-nmd-pass] > [data-nmd-pass] > :not([data-nmd-pass])`, `> [data-nmd-pass] > [data-nmd-pass] > [data-nmd-pass] > :not([data-nmd-pass])`];
    const lockedPrefix = s === 'locked' ? `${rootSel}[data-nmd-locked] ` : s === 'hover' || s === 'pressed' ? `${rootSel}:not([data-nmd-locked]) ` : `${rootSel} `;
    const sel = bodies.flatMap((body) => STATE_SEL[s](`.${cls}.${cls} ${body}`).split(', ').map((x) => lockedPrefix + x.trim()));
    rules.push(`${sel.join(',')}{${d}}`);
  }
  return rules;
}

/** Declarations for the component's outer box (inline style). */
export const boxStyle = (sx: Sx | undefined): Bag | undefined => (sx?.box && Object.keys(sx.box).length ? sx.box : undefined);

// ------------------------------------------------------------------------------------------------ tokens
export type TokenFamily = 'color' | 'spacing' | 'radius' | 'shadow' | 'font' | 'size' | 'duration' | 'ease' | 'opacity' | 'elevation' | 'breakpoint' | 'weight' | 'dimension';
const FAMILIES: Record<string, TokenFamily> = { color: 'color', colors: 'color', spacing: 'spacing', space: 'spacing', radius: 'radius', shadow: 'shadow', font: 'font', size: 'size', duration: 'duration', ease: 'ease', opacity: 'opacity', elevation: 'elevation', breakpoint: 'breakpoint', weight: 'weight', dim: 'dimension' };
export const TOKEN_NAME_RE = /^[a-z][A-Za-z0-9]{0,23}(\.[a-z0-9][A-Za-z0-9]{0,23}){0,3}$/;
export const tokenFamily = (name: string): TokenFamily | undefined => { const h = name.split('.')[0]!; return name.includes('.') && Object.hasOwn(FAMILIES, h) ? FAMILIES[h] : undefined; };
/** CSS custom property that carries a token (`color.primary` → `--nmd-t-color-primary`). */
export const tokenVarName = (name: string): string => `--nmd-t-${name.replace(/\./g, '-')}`;

/** Validates a dotted token value by family. Returns the value as stored (strings are safe CSS pieces). */
export function checkFamilyToken(name: string, v: unknown): { ok: true; value: string | number } | { ok: false; error: string } {
  const fam = tokenFamily(name);
  if (!fam) return { ok: false, error: `unknown token family in "${name}" (expected one of: ${Object.keys(FAMILIES).join(', ')})` };
  const n = num(v);
  const bad = (m: string) => ({ ok: false as const, error: `${name}: ${m}` });
  switch (fam) {
    case 'color': { const s = typeof v === 'string' ? sanitizeColor(v.trim()) : null; return s ? { ok: true, value: paletteColor(s) } : bad(`"${String(v)}" is not a valid color`); }
    case 'spacing': case 'size': return n !== undefined && n >= 0 && n <= 200 ? { ok: true, value: n } : bad('must be a number 0–200');
    case 'radius': return n !== undefined && n >= 0 && n <= 999 ? { ok: true, value: n } : bad('must be a number 0–999');
    case 'duration': return n !== undefined && n >= 0 && n <= 5000 ? { ok: true, value: n } : bad('must be milliseconds 0–5000');
    case 'opacity': return n !== undefined && n >= 0 && n <= 1 ? { ok: true, value: n } : bad('must be 0–1');
    case 'elevation': return n !== undefined && n >= 0 && n <= 24 ? { ok: true, value: n } : bad('must be 0–24');
    case 'breakpoint': case 'dimension': return n !== undefined && n >= 0 && n <= 8000 ? { ok: true, value: n } : bad('must be px 0–8000');
    case 'weight': return n !== undefined && n >= 100 && n <= 900 ? { ok: true, value: Math.round(n / 100) * 100 } : bad('must be 100–900');
    case 'ease': return typeof v === 'string' && ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out'].includes(v) ? { ok: true, value: v } : bad('must be linear | ease | ease-in | ease-out | ease-in-out');
    case 'font': return typeof v === 'string' && (Object.hasOwn(FONTS, v) || /^[A-Za-z0-9 _-]{1,40}$/.test(v.trim())) ? { ok: true, value: v.trim() } : bad('must be a plain family name');
    case 'shadow': return typeof v === 'string' && Object.hasOwn(SHADOWS, v) ? { ok: true, value: v } : bad(`must be a preset: ${Object.keys(SHADOWS).join(', ')}`);
  }
}

/** CSS value to publish for a stored token (units, presets). */
export function tokenCssValue(name: string, v: string | number): string | undefined {
  const fam = tokenFamily(name);
  switch (fam) {
    case 'spacing': return px(Number(v));
    case 'size': case 'radius': case 'breakpoint': case 'dimension': return px(Number(v));
    case 'duration': return `${Number(v)}ms`;
    case 'opacity': case 'weight': return String(v);
    case 'elevation': { const e = Number(v); return e <= 0 ? 'none' : `0 ${px(e / 2)} ${px(e * 1.5)} rgb(0 0 0 / ${Math.min(0.4, 0.08 + e * 0.015).toFixed(2)})`; }
    case 'color': case 'ease': return String(v);
    case 'font': return Object.hasOwn(FONTS, String(v)) ? FONTS[String(v)] : `"${String(v)}", ${FONTS.sans}`;
    case 'shadow': return SHADOWS[String(v)];
    default: return undefined;
  }
}

/**
 * Resolves references between tokens (`color.surface.hover: surface`). A string value that names another token is a reference. Cycles and dangling
 * references are reported and the offending tokens dropped. `known` are tokens that exist outside this table (legacy names, host tokens).
 */
/** Longest allowed chain of token → token references. */
export const MAX_TOKEN_CHAIN = 16;
export function resolveTokenRefs(raw: Record<string, unknown>, isKnown: (n: string) => boolean = () => false): { values: Record<string, string | number>; errors: { token: string; message: string }[] } {
  const values: Record<string, string | number> = {};
  const errors: { token: string; message: string }[] = [];
  const state = new Map<string, 0 | 1 | 2>(), depth = new Map<string, number>();
  const visit = (name: string, chain: string[]): string | number | undefined => {
    if (Object.hasOwn(values, name)) return values[name];
    if (chain.length >= MAX_TOKEN_CHAIN) { errors.push({ token: name, message: `token reference chain longer than ${MAX_TOKEN_CHAIN}` }); return undefined; }
    if (state.get(name) === 1) { errors.push({ token: name, message: `circular token reference: ${[...chain, name].join(' → ')}` }); return undefined; }
    if (!Object.hasOwn(raw, name)) return undefined;
    state.set(name, 1);
    const v = raw[name];
    let out: string | number | undefined;
    if (typeof v === 'string' && v !== name && (Object.hasOwn(raw, v) || isKnown(v)) && !/^#|^[a-z]+\(/.test(v)) {
      out = Object.hasOwn(raw, v) ? visit(v, [...chain, name]) : undefined;
      if (Object.hasOwn(raw, v)) { const d = (depth.get(v) ?? 0) + 1; depth.set(name, d); if (d > MAX_TOKEN_CHAIN) { errors.push({ token: name, message: `token reference chain longer than ${MAX_TOKEN_CHAIN}` }); state.set(name, 2); return undefined; } }
      if (out === undefined && !Object.hasOwn(raw, v)) out = v;                  // reference to a token defined elsewhere: keep the name, resolved by the caller
      if (out === undefined) errors.push({ token: name, message: `token "${name}" refers to "${v}", which could not be resolved` });
    } else out = typeof v === 'string' || typeof v === 'number' ? v : undefined;
    state.set(name, 2);
    if (out !== undefined) values[name] = out;
    return out;
  };
  for (const k of Object.keys(raw)) visit(k, []);
  return { values, errors };
}

// ------------------------------------------------------------------------------------------------ host styling policy and document sheet
/** What the host decides about visual customization. A lower level (surface, document) can narrow these, never widen them. */
export interface StylingConfig {
  /** The host's design system (tokens + component styles + named styles + variants). */
  designSystem?: ThemeDef;
  /** extend: defaults + design system. replace: renderer decoration is reset, only the design system decorates. unstyled: reset, nothing decorates. */
  mode?: DesignMode;
  /** Theme supplied by the Surface (layer between host design system and document theme). */
  surfaceTheme?: ThemeDef;
  allowDocumentThemes?: boolean;
  allowComponentVariants?: boolean;
  allowReactiveStyles?: boolean;
  /** Tokens a document can never set (`security.warning`…). */
  protectedTokens?: string[];
  /** Style properties a document can never set. */
  protectedProps?: string[];
  /** Font families documents may name besides sans/serif/mono/system. */
  fonts?: string[];
  /** Themes the host registered by name. A document may select or extend them only when `allowExternalThemes` is true. */
  library?: Record<string, ThemeDef>;
  allowExternalThemes?: boolean;
  /** Force the high-contrast color scheme tokens of the design system. */
  highContrast?: boolean;
  /** Record which layer each effective value came from (inspector). */
  trace?: boolean;
}
/** A document's own declarations (top level): the unnamed base theme, named themes, and which one is active. */
export interface DocSheet { base: ThemeDef; themes: Record<string, ThemeDef>; active?: string }

/** Built-in tokens and the CSS variable the default theme publishes for each. */
export const BUILTIN_TOKEN_VARS: Readonly<Record<string, string>> = Object.freeze({
  'color.primary': '--nmd-accent', 'color.secondary': '--nmd-c2', 'color.background': '--nmd-bg', 'color.surface': '--nmd-surface', 'color.surface.hover': '--nmd-surface2',
  'color.text': '--nmd-fg', 'color.text.muted': '--nmd-muted', 'color.border': '--nmd-border', 'color.success': '--nmd-ok', 'color.warning': '--nmd-warn', 'color.danger': '--nmd-err', 'color.info': '--nmd-info',
  'radius.md': '--nmd-radius', 'spacing.sm': '--nmd-t-spacing-sm', 'spacing.md': '--nmd-t-spacing-md', 'spacing.lg': '--nmd-t-spacing-lg', 'radius.sm': '--nmd-t-radius-sm', 'radius.lg': '--nmd-t-radius-lg', 'radius.full': '--nmd-t-radius-full',
});

/** What the host says about designing: a mode plus a source (a theme object, or the text of a `.nmdtheme` file loaded by the caller). */
export interface DesignSystemOption { mode?: DesignMode; source?: ThemeDef }

/**
 * Combines styling policy from outer to inner levels (host → surface → document instance). A lower level can narrow permissions and add protections,
 * never widen them: a `false` anywhere wins; protected names accumulate; font allowlists intersect.
 */
export function mergeStyling(...levels: (StylingConfig | undefined)[]): StylingConfig {
  const ls = levels.filter((l): l is StylingConfig => !!l);
  const out: StylingConfig = {};
  const flag = (k: 'allowDocumentThemes' | 'allowComponentVariants' | 'allowReactiveStyles' | 'allowExternalThemes') => {
    const vs = ls.map((l) => l[k]).filter((v) => v !== undefined);
    if (vs.length) out[k] = vs.every((v) => v === true);
  };
  flag('allowDocumentThemes'); flag('allowComponentVariants'); flag('allowReactiveStyles'); flag('allowExternalThemes');
  const union = (k: 'protectedTokens' | 'protectedProps') => { const u = [...new Set(ls.flatMap((l) => l[k] ?? []))]; if (u.length) out[k] = u; };
  union('protectedTokens'); union('protectedProps');
  const fonts = ls.map((l) => l.fonts).filter((f): f is string[] => !!f);
  if (fonts.length) out.fonts = fonts.reduce((a, b) => a.filter((x) => b.includes(x)));
  for (const l of ls) {
    if (l.designSystem) out.designSystem = l.designSystem;
    if (l.mode) out.mode = l.mode;
    if (l.surfaceTheme) out.surfaceTheme = l.surfaceTheme;
    if (l.library) out.library = { ...out.library, ...l.library };
    if (l.highContrast !== undefined) out.highContrast = out.highContrast || l.highContrast;
    if (l.trace !== undefined) out.trace = l.trace;
  }
  return out;
}
