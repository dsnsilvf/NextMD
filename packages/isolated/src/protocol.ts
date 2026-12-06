/**
 * NextMD isolation protocol v1. Every message crosses a MessagePort between the trusted host and the sandboxed guest and is validated at
 * RUNTIME on receipt (TypeScript types are not a defence against a hostile peer). Data only: nothing received is ever evaluated.
 */
export const PROTOCOL_VERSION = 1;
export const MAX_MESSAGE_BYTES = 256 * 1024;   // approximate serialized size
export const MAX_DEPTH = 12;
export const MAX_KEYS = 2000;

export type HostToGuest =
  | { t: 'init'; source: string; config: GuestConfig }
  | { t: 'update'; source: string }
  | { t: 'patch'; text: string }
  | { t: 'respond'; requestId: string; data?: unknown; error?: string }
  | { t: 'resource-result'; id: string; ok: boolean; mime?: string; bytes?: ArrayBuffer; error?: string }
  | { t: 'lock'; locked: boolean }
  | { t: 'suspend' } | { t: 'resume' }
  | { t: 'resize'; width: number; height: number }
  | { t: 'a11y'; highContrast: boolean; reducedMotion: boolean }
  | { t: 'scheme'; colorScheme: 'light' | 'dark' | 'auto' | 'inherit'; lockTheme?: boolean }
  | { t: 'ping'; n: number }
  | { t: 'destroy' };
export type GuestToHost =
  | { t: 'ready'; diagnostics: number }
  | { t: 'emit'; requestId: string; name: string; payload: unknown }
  | { t: 'resource'; id: string; url: string; kind: 'image' | 'video' | 'audio' }
  | { t: 'resize-request'; width: number; height: number }
  | { t: 'diagnostics'; items: { severity: string; message: string; code?: string; hint?: string; line?: number; col?: number }[] }
  | { t: 'violation'; kind: string; detail: string }
  | { t: 'pong'; n: number }
  | { t: 'destroyed' };
/** Limits on what the shell will render. A tree over a limit is REJECTED (the last good tree stays) and reported as a violation `render-limit`. */
export interface RenderLimits { maxNodes?: number; maxDepth?: number; maxStyleDecls?: number; maxDeclsPerNode?: number; maxCanvasItems?: number; maxAnimatedShapes?: number; maxTreesPerSecond?: number; maxInflight?: number }
export const DEFAULT_RENDER_LIMITS: Required<RenderLimits> = { maxNodes: 20000, maxDepth: 120, maxStyleDecls: 150000, maxDeclsPerNode: 400, maxCanvasItems: 5000, maxAnimatedShapes: 100, maxTreesPerSecond: 30, maxInflight: 2 };
export interface HostFont { family: string; data: ArrayBuffer; weight?: string }
export const MAX_FONT_BYTES = 400_000, MAX_FONTS = 4;
export interface GuestConfig {
  profile: 'untrusted' | 'preview';
  surface: { type: 'inline' | 'panel' | 'application' | 'canvas'; width: number; height: number };
  maxNodes?: number; maxSourceBytes?: number; allowedEvents?: string[];
  /** Renderer-side limits (enforced in the shell on every tree before it is committed; host-configurable, never document-configurable). */
  render?: RenderLimits;
  /** Local-only permissions the guest's own gate may allow (cheap, sandbox-contained). Outward effects are never decided in the guest. */ /** Hosts the guest's own URL check lets through to the host's Resource Broker (which remains the authority). */ allowedHosts?: string[]; allow?: ('animation' | 'timer' | 'media.play')[]; highContrast?: boolean; reducedMotion?: boolean; /** Host colour scheme (2.7.2). Host-only: a document cannot set it; `lockTheme` makes it override the document's own `mode`. */ colorScheme?: 'light' | 'dark' | 'auto' | 'inherit'; lockTheme?: boolean; /** Locale + string overrides for built-in UI text (host-only). */ locale?: string; messages?: Record<string, string>; designMode?: 'extend' | 'replace' | 'unstyled'; /** Host-supplied font files (2.7.3). Bytes, never URLs: the guest CSP stays `font-src blob: data:` and no document can request a font. */ fonts?: HostFont[];
}
export type Envelope<M> = { v: typeof PROTOCOL_VERSION; inst: string; seq: number } & M;

const H2G = new Set(['init', 'update', 'patch', 'respond', 'resource-result', 'lock', 'suspend', 'resume', 'resize', 'a11y', 'scheme', 'ping', 'destroy']);
const G2H = new Set(['ready', 'emit', 'resource', 'resize-request', 'diagnostics', 'violation', 'pong', 'destroyed']);
const KINDS = new Set(['image', 'video', 'audio']);
const SURF = new Set(['inline', 'panel', 'application', 'canvas']);

export type Verdict = { ok: true } | { ok: false; reason: string };
const bad = (reason: string): Verdict => ({ ok: false, reason });
const OK: Verdict = { ok: true };
const str = (v: unknown, max = 4096): v is string => typeof v === 'string' && v.length <= max;
const num = (v: unknown, lo = -1e7, hi = 1e7): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Bounded structural check of arbitrary payload data: plain JSON-like values only, no prototype tricks, no cycles, bounded depth/keys/bytes. */
export function checkData(v: unknown, budget = { bytes: MAX_MESSAGE_BYTES, keys: MAX_KEYS }, depth = 0): Verdict {
  if (depth > MAX_DEPTH) return bad('too deep');
  if (v === null || v === undefined) return OK;
  switch (typeof v) {
    case 'boolean': return OK;
    case 'number': return Number.isFinite(v) ? OK : bad('non-finite number');
    case 'string': budget.bytes -= v.length; return budget.bytes < 0 ? bad('too large') : OK;
    case 'object': {
      if (v instanceof ArrayBuffer) { budget.bytes -= v.byteLength; return budget.bytes < -MAX_RESOURCE_BYTES ? bad('too large') : OK; }
      const proto = Object.getPrototypeOf(v);
      if (Array.isArray(v)) { if ((budget.keys -= v.length) < 0) return bad('too many keys'); for (const x of v) { const r = checkData(x, budget, depth + 1); if (!r.ok) return r; } return OK; }
      if (proto !== Object.prototype && proto !== null) return bad('non-plain object');
      for (const k of Object.keys(v)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return bad('forbidden key');
        if (--budget.keys < 0) return bad('too many keys');
        budget.bytes -= k.length;
        const r = checkData((v as Record<string, unknown>)[k], budget, depth + 1); if (!r.ok) return r;
      }
      return budget.bytes < 0 ? bad('too large') : OK;
    }
    default: return bad(`forbidden type ${typeof v}`);   // functions, symbols, bigint
  }
}
export const MAX_RESOURCE_BYTES = 8 * 1024 * 1024;

export function validateConfig(c: unknown): Verdict {
  if (!c || typeof c !== 'object') return bad('config');
  const o = c as Record<string, unknown>;
  if (o.profile !== 'untrusted' && o.profile !== 'preview') return bad('profile');
  const s = o.surface as Record<string, unknown> | undefined;
  if (!s || !SURF.has(s.type as string) || !num(s.width, 0, 10000) || !num(s.height, 0, 10000)) return bad('surface');
  for (const k of ['maxNodes', 'maxSourceBytes']) if (o[k] !== undefined && !num(o[k], 1, 1e7)) return bad(k);
  if (o.render !== undefined) { const r = o.render as Record<string, unknown>; if (!r || typeof r !== 'object' || Array.isArray(r) || Object.keys(r).some((k) => !(k in DEFAULT_RENDER_LIMITS)) || Object.values(r).some((x) => !num(x, 1, 1e7))) return bad('render'); }
  if (o.allowedEvents !== undefined && (!Array.isArray(o.allowedEvents) || o.allowedEvents.length > 200 || !o.allowedEvents.every((x) => str(x, 100)))) return bad('allowedEvents');
  if (o.allowedHosts !== undefined && (!Array.isArray(o.allowedHosts) || o.allowedHosts.length > 100 || !o.allowedHosts.every((x) => str(x, 253)))) return bad('allowedHosts');
  if (o.allow !== undefined && (!Array.isArray(o.allow) || !o.allow.every((x) => x === 'animation' || x === 'timer' || x === 'media.play'))) return bad('allow');
  if (o.fonts !== undefined && (!Array.isArray(o.fonts) || o.fonts.length > MAX_FONTS || !o.fonts.every((f) => f && typeof f === 'object' && /^[A-Za-z][\w .-]{0,39}$/.test((f as HostFont).family) && (f as HostFont).data instanceof ArrayBuffer && (f as HostFont).data.byteLength > 0 && (f as HostFont).data.byteLength <= MAX_FONT_BYTES && ((f as HostFont).weight === undefined || /^\d{3}( \d{3})?$/.test((f as HostFont).weight!))))) return bad('fonts');
  if (o.designMode !== undefined && !['extend', 'replace', 'unstyled'].includes(o.designMode as string)) return bad('designMode');
  return OK;
}

/** Validates a received message. `dir` is the direction the message was RECEIVED from. */
export function validate(raw: unknown, dir: 'h2g' | 'g2h', expect: { inst: string; lastSeq: number }): Verdict {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return bad('not an object');
  const m = raw as Record<string, unknown>;
  const size = checkData(m); if (!size.ok) return bad(`payload: ${size.reason}`);
  if (m.v !== PROTOCOL_VERSION) return bad('version');
  if (m.inst !== expect.inst) return bad('instance mismatch');
  if (!Number.isInteger(m.seq) || (m.seq as number) <= expect.lastSeq) return bad('stale or duplicate sequence');
  if (typeof m.t !== 'string' || !(dir === 'h2g' ? H2G : G2H).has(m.t)) return bad('unknown type');
  switch (m.t) {
    case 'init': return str(m.source, 2_000_000) ? validateConfig(m.config) : bad('source');
    case 'update': return str(m.source, 2_000_000) ? OK : bad('source');
    case 'patch': return str(m.text, 200_000) ? OK : bad('text');
    case 'respond': return str(m.requestId, 100) && (m.error === undefined || str(m.error, 1000)) ? OK : bad('respond');
    case 'resource-result': return str(m.id, 100) && typeof m.ok === 'boolean' && (m.bytes === undefined || m.bytes instanceof ArrayBuffer) ? OK : bad('resource-result');
    case 'lock': return typeof m.locked === 'boolean' ? OK : bad('lock');
    case 'resize': case 'resize-request': return num(m.width, 0, 100000) && num(m.height, 0, 100000) ? OK : bad('size');
    case 'a11y': return typeof m.highContrast === 'boolean' && typeof m.reducedMotion === 'boolean' ? OK : bad('a11y');
    case 'ping': case 'pong': return num(m.n, 0, 1e12) ? OK : bad('n');
    case 'emit': return str(m.requestId, 100) && str(m.name, 100) ? OK : bad('emit');
    case 'resource': return str(m.id, 100) && str(m.url, 2048) && KINDS.has(m.kind as string) ? OK : bad('resource');
    case 'diagnostics': return Array.isArray(m.items) && m.items.length <= 100 && m.items.every((i) => { const x = i as { message?: unknown; severity?: unknown; code?: unknown; hint?: unknown; line?: unknown; col?: unknown }; return i && str(x.message, 500) && str(x.severity, 20) && (x.code === undefined || str(x.code, 60)) && (x.hint === undefined || str(x.hint, 300)) && (x.line === undefined || num(x.line, 0, 1e7)) && (x.col === undefined || num(x.col, 0, 1e7)); }) ? OK : bad('diagnostics');
    case 'violation': return str(m.kind, 100) && str(m.detail, 500) ? OK : bad('violation');
    case 'ready': return num(m.diagnostics, 0, 1e6) ? OK : bad('ready');
    default: return OK;   // suspend, resume, destroy, destroyed
  }
}
