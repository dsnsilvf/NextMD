import { paletteColor, sanitizeColor } from './security';
import { checkFamilyToken, TOKEN_NAME_RE, tokenCssValue, tokenFamily, tokenVarName } from './style';

export type ThemeMode = 'light' | 'dark' | 'auto' | 'inherit';
export type Tokens = Record<string, string | number>;
/** A document theme: shared tokens plus per-color-scheme overrides. */
export interface ThemeSet { mode?: ThemeMode; base: Tokens; light: Tokens; dark: Tokens }
export const emptyTheme = (): ThemeSet => ({ base: {}, light: {}, dark: {} });

export interface TokenDef { name: string; type: 'color' | 'number' | 'enum' | 'font' | 'mode'; values?: readonly string[]; min?: number; max?: number; doc: string }
export const DENSITY: Record<string, number> = { compact: 0.75, comfortable: 1, spacious: 1.3 };
export const PALETTES: Record<string, string[]> = {
  indigo: ['#5b5bf0', '#14b8a6', '#f59e0b', '#ec4899', '#3b82f6', '#84cc16'],
  ocean: ['#0284c7', '#06b6d4', '#14b8a6', '#6366f1', '#0ea5e9', '#22c55e'],
  forest: ['#15803d', '#65a30d', '#ca8a04', '#0f766e', '#84cc16', '#b45309'],
  sunset: ['#ea580c', '#e11d48', '#f59e0b', '#c026d3', '#facc15', '#7c3aed'],
  rose: ['#e11d48', '#ec4899', '#f97316', '#8b5cf6', '#f43f5e', '#14b8a6'],
  mono: ['#334155', '#64748b', '#94a3b8', '#475569', '#1e293b', '#cbd5e1'],
};
export const TOKEN_DEFS: TokenDef[] = [
  { name: 'mode', type: 'mode', values: ['light', 'dark', 'auto', 'inherit'], doc: 'Color scheme. auto = follow the system; inherit = follow the host app.' },
  { name: 'palette', type: 'enum', values: Object.keys(PALETTES), doc: 'Preset chart/accent palette.' },
  { name: 'primary', type: 'color', doc: 'Accent / brand color (buttons, focus, first chart series).' },
  { name: 'secondary', type: 'color', doc: 'Second accent (second chart series).' },
  { name: 'background', type: 'color', doc: 'Document background.' },
  { name: 'surface', type: 'color', doc: 'Cards and panels.' },
  { name: 'text', type: 'color', doc: 'Main text color.' },
  { name: 'muted', type: 'color', doc: 'Secondary text color.' },
  { name: 'border', type: 'color', doc: 'Borders and dividers.' },
  { name: 'success', type: 'color', doc: 'Positive feedback color.' },
  { name: 'warning', type: 'color', doc: 'Warning color.' },
  { name: 'danger', type: 'color', doc: 'Error / destructive color.' },
  { name: 'info', type: 'color', doc: 'Informational color.' },
  { name: 'radius', type: 'number', min: 0, max: 48, doc: 'Corner radius in px.' },
  { name: 'density', type: 'enum', values: Object.keys(DENSITY), doc: 'Spacing scale: compact | comfortable | spacious.' },
  { name: 'spacing', type: 'number', min: 2, max: 8, doc: 'Base spacing unit in px (default 4).' },
  { name: 'font', type: 'font', doc: 'Font family name (e.g. Inter).' },
  { name: 'fontSize', type: 'number', min: 10, max: 24, doc: 'Base font size in px.' },
  { name: 'shadow', type: 'enum', values: ['none', 'sm', 'md', 'lg'], doc: 'Elevation of cards.' },
];
const BY_NAME = new Map(TOKEN_DEFS.map((d) => [d.name, d]));
export const isTokenName = (n: string) => BY_NAME.has(n) || (TOKEN_NAME_RE.test(n) && tokenFamily(n) !== undefined);

/** Validates one token value; returns the normalized value or an error message. */
export function checkToken(name: string, v: unknown): { ok: true; value: string | number } | { ok: false; error: string } {
  const d = BY_NAME.get(name);
  if (!d) return name.includes('.') && TOKEN_NAME_RE.test(name) ? checkFamilyToken(name, v) : { ok: false, error: `unknown theme token "${name}"` };
  switch (d.type) {
    case 'color': { const c = sanitizeColor(v); return c ? { ok: true, value: paletteColor(c) } : { ok: false, error: `"${String(v)}" is not a valid color` }; }
    case 'number': { const n = typeof v === 'string' ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) && n >= d.min! && n <= d.max! ? { ok: true, value: n } : { ok: false, error: `${name} must be a number between ${d.min} and ${d.max}` }; }
    case 'enum': case 'mode': return typeof v === 'string' && d.values!.includes(v) ? { ok: true, value: v } : { ok: false, error: `${name} must be one of: ${d.values!.join(', ')}` };
    case 'font': return typeof v === 'string' && /^[A-Za-z0-9 _-]{1,40}$/.test(v.trim()) ? { ok: true, value: v.trim() } : { ok: false, error: 'font must be a plain family name' };
  }
}

/** Merges `over` on top of `under` (token-wise). */
export function mergeThemes(under: ThemeSet, over: ThemeSet): ThemeSet {
  return { mode: over.mode ?? under.mode, base: { ...under.base, ...over.base }, light: { ...under.light, ...over.light }, dark: { ...under.dark, ...over.dark } };
}

/** Tokens effective for a color scheme (mode key excluded). */
export function effectiveTokens(t: ThemeSet, dark: boolean): Tokens { return { ...t.base, ...(dark ? t.dark : t.light) }; }

/** CSS custom properties (`--nmd-*`) for a theme in the given color scheme. Only tokens that are set produce variables. */
export function themeVars(t: ThemeSet, dark: boolean): Record<string, string> {
  const k = effectiveTokens(t, dark);
  const v: Record<string, string> = {};
  const s = (x: string | number | undefined) => (x === undefined ? undefined : String(x));
  const pal = typeof k.palette === 'string' ? PALETTES[k.palette] : undefined;
  if (pal) pal.forEach((c, i) => { v[`--nmd-c${i + 1}`] = c; });
  if (pal) { v['--nmd-accent'] = pal[0]!; v['--nmd-node-stroke'] = pal[0]!; }
  const set = (css: string, x: string | number | undefined) => { const y = s(x); if (y !== undefined) v[css] = y; };
  if (k.primary !== undefined) { set('--nmd-accent', k.primary); v['--nmd-accent-fg'] = '#ffffff'; set('--nmd-c1', k.primary); set('--nmd-node-stroke', k.primary); v['--nmd-node-fill'] = `color-mix(in srgb, ${k.primary} 14%, transparent)`; }
  set('--nmd-c2', k.secondary);
  set('--nmd-bg', k.background);
  if (k.surface !== undefined) { set('--nmd-surface', k.surface); v['--nmd-surface2'] = `color-mix(in srgb, var(--nmd-fg) 6%, ${k.surface})`; }
  set('--nmd-fg', k.text); set('--nmd-muted', k.muted); set('--nmd-border', k.border);
  set('--nmd-ok', k.success); set('--nmd-warn', k.warning); set('--nmd-err', k.danger); set('--nmd-info', k.info);
  if (k.radius !== undefined) v['--nmd-radius'] = `${k.radius}px`;
  if (k.density !== undefined) v['--nmd-density'] = String(DENSITY[String(k.density)] ?? 1);
  if (k.spacing !== undefined) v['--nmd-space'] = `${k.spacing}px`;
  if (k.fontSize !== undefined) v['--nmd-font-size'] = `${k.fontSize}px`;
  if (k.font !== undefined) { const f = String(k.font).replace(/[^\w .-]/g, '').slice(0, 60); v['--nmd-font'] = `"${f}", ${/mono|code|consolas|menlo|courier/i.test(f) ? 'ui-monospace, SFMono-Regular, monospace' : /georgia|times|serif|garamond|palatino|charter|merriweather|playfair|lora/i.test(f) && !/sans/i.test(f) ? 'ui-serif, Georgia, "Times New Roman", serif' : 'ui-sans-serif, system-ui, sans-serif'}`; }
  if (k.shadow !== undefined) v['--nmd-shadow'] = { none: 'none', sm: '0 1px 2px rgb(0 0 0/.08)', md: '0 4px 12px rgb(0 0 0/.12)', lg: '0 12px 32px rgb(0 0 0/.18)' }[String(k.shadow)] ?? 'none';
  for (const [name, val] of Object.entries(k)) { if (!name.includes('.')) continue; const css = tokenCssValue(name, val); if (css !== undefined) v[tokenVarName(name)] = css; }
  return v;
}

/** Which color scheme to render. `hostDark` is what the host application currently uses. */
export function resolveScheme(mode: ThemeMode | undefined, host: { mode?: ThemeMode; lock?: boolean; hostDark: boolean; systemDark: boolean }): boolean {
  const m = host.lock ? host.mode ?? 'inherit' : mode ?? host.mode ?? 'inherit';
  return m === 'dark' ? true : m === 'light' ? false : m === 'auto' ? host.systemDark : host.hostDark;
}
