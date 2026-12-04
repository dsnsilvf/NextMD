/** Keys that must never be traversed or assigned (prototype pollution). */
export const BLOCKED_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);

export interface ResourcePolicy {
  allowExternal: boolean; allowedHosts: string[];
  /** Host-resolved reference schemes (`attachment://`, `asset://`). They are inert until a resolver is registered. */
  schemes: string[];
  maxDataBytes: number;
}
export const DEFAULT_POLICY: ResourcePolicy = { allowExternal: false, allowedHosts: [], schemes: ['attachment', 'asset'], maxDataBytes: 262_144 };

export type UrlKind = 'link' | 'media';
export type UrlCheck = { ok: true; url: string } | { ok: false; reason: string };

/** Validates a URL against the resource policy. Strips control chars (scheme-smuggling like "java\nscript:"). */
export function checkUrl(input: string, kind: UrlKind, policy: ResourcePolicy = DEFAULT_POLICY): UrlCheck {
  let url = '';
  for (const ch of input) if (ch.charCodeAt(0) > 32 && ch.charCodeAt(0) !== 127) url += ch;
  if (!url) return { ok: false, reason: 'empty URL' };
  const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(url)?.[1]?.toLowerCase();
  if (!scheme && !url.startsWith('//')) return { ok: true, url };
  if (scheme === 'data') {
    if (kind !== 'media' || !/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(url)) return { ok: false, reason: 'data: URLs are only allowed for base64 raster images' };
    return url.length * 0.75 > policy.maxDataBytes ? { ok: false, reason: `data: URL exceeds ${policy.maxDataBytes} bytes` } : { ok: true, url };
  }
  if (scheme && policy.schemes.includes(scheme)) {
    return /^[a-z]+:\/\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]+$/i.test(url) && !url.includes('..') ? { ok: true, url } : { ok: false, reason: `malformed ${scheme}:// reference` };
  }
  if (scheme === 'mailto' || scheme === 'tel') return kind === 'link' ? { ok: true, url } : { ok: false, reason: `${scheme}: is not a media URL` };
  if (scheme && scheme !== 'http' && scheme !== 'https') return { ok: false, reason: `scheme "${scheme}:" is not allowed` };
  let host: string;
  try { host = new URL(url, 'https://placeholder.invalid').hostname.toLowerCase(); } catch { return { ok: false, reason: 'malformed URL' }; }
  if (kind === 'link') return { ok: true, url };
  const listed = policy.allowedHosts.some((h) => host === h.toLowerCase() || host.endsWith('.' + h.toLowerCase()));
  // `allowExternal` means "the public internet", never the user's own machine or network (router/intranet probing via <img>): those
  // must be allowed by name in `allowedHosts`.
  if (listed || (policy.allowExternal && !isPrivateHost(host))) return { ok: true, url };
  if (policy.allowExternal) return { ok: false, reason: `local/private address "${host}" blocked (list it in allowedHosts to allow)` };
  return { ok: false, reason: `external resource "${host}" blocked by policy` };
}

/** Loopback, link-local, private (RFC 1918 / ULA), CGNAT and non-public names. Hostnames are compared as the URL parser normalized them. */
export function isPrivateHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.lan') || h.endsWith('.home.arpa') || (!h.includes('.') && !h.includes(':'))) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (h.includes(':')) {                       // IPv6 (incl. IPv4-mapped ::ffff:a.b.c.d)
    if (h === '::1' || h === '::' || /^f[cd]/.test(h) || /^fe[89ab]/.test(h)) return true;
    const mapped = /^::ffff:(.+)$/.exec(h);
    return mapped ? (mapped[1]!.includes('.') ? isPrivateHost(mapped[1]!) : true) : false;
  }
  return false;
}

const COLOR_RES = [
  /^#[0-9a-f]{3,8}$/i,
  /^[a-z]{3,30}$/i,
  /^(rgb|rgba|hsl|hsla)\(\s*[-0-9.,%\s/]+(deg)?\s*\)$/i,
  /^var\(--[a-z0-9-]+\)$/i,
];
/** Returns the color if it is a safe CSS color token, otherwise null. */
export function sanitizeColor(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s.length <= 64 && COLOR_RES.some((r) => r.test(s)) ? s : null;
}

/** Friendly palette: named colors map to tuned values that work in light and dark themes. */
export const PALETTE: Readonly<Record<string, string>> = {
  // Phase 2.6: tuned so each name meets WCAG AA (≥ 4.5:1) BOTH as text on white and as a background under white text; dark themes keep ≥ 3:1 for non-text use.
  blue: '#2563eb', indigo: '#4f46e5', purple: '#7c3aed', pink: '#db2777', red: '#dc2626', orange: '#c2410c',
  yellow: '#854d0e', green: '#15803d', teal: '#0f766e', cyan: '#0e7490', gray: '#4b5563', slate: '#475569',
  white: '#ffffff', black: '#111827',
};
/** Applies the palette to a (already sanitized) color token. */
/** Semantic tokens follow the active theme (CSS variables), so they re-theme live. */
export const SEMANTIC: Readonly<Record<string, string>> = {
  primary: 'var(--nmd-accent)', success: 'var(--nmd-ok)', warning: 'var(--nmd-warn)', danger: 'var(--nmd-err)', error: 'var(--nmd-err)',
  info: 'var(--nmd-info)', muted: 'var(--nmd-muted)', surface: 'var(--nmd-surface2)', border: 'var(--nmd-border)', text: 'var(--nmd-fg)',
};
export function paletteColor(c: string): string {
  const k = c.toLowerCase();
  return Object.hasOwn(SEMANTIC, k) ? SEMANTIC[k]! : Object.hasOwn(PALETTE, k) ? PALETTE[k]! : c;
}

/** Names usable as bare color words inside expressions (`color=ok ? green : red`): palette and semantic names. Variables with the same name win. */
export const isColorWord = (n: string): boolean => Object.hasOwn(PALETTE, n) || Object.hasOwn(SEMANTIC, n);
