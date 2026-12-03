import { BLOCKED_KEYS } from '@nextmd/core';

export interface PayloadLimits { maxDepth: number; maxBytes: number; maxKeys: number }
export const DEFAULT_PAYLOAD_LIMITS: PayloadLimits = { maxDepth: 8, maxBytes: 65_536, maxKeys: 500 };

/** Copies untrusted data into plain JSON (no functions, no prototype tricks); throws when it exceeds the limits. */
export function sanitizeData(v: unknown, lim: PayloadLimits = DEFAULT_PAYLOAD_LIMITS): unknown {
  let keys = 0;
  const walk = (x: unknown, d: number): unknown => {
    if (d > lim.maxDepth) throw new Error(`payload nested deeper than ${lim.maxDepth}`);
    if (x === null || typeof x === 'string' || typeof x === 'boolean') return x;
    if (typeof x === 'number') return Number.isFinite(x) ? x : null;
    if (Array.isArray(x)) { if ((keys += x.length) > lim.maxKeys) throw new Error('payload too large'); return x.map((y) => walk(y, d + 1)); }
    if (typeof x === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, y] of Object.entries(x as Record<string, unknown>)) {
        if (BLOCKED_KEYS.has(k) || typeof y === 'function') continue;
        if (++keys > lim.maxKeys) throw new Error('payload too large');
        out[k] = walk(y, d + 1);
      }
      return out;
    }
    return null;
  };
  const out = walk(v, 0);
  if (JSON.stringify(out ?? null).length > lim.maxBytes) throw new Error(`payload exceeds ${lim.maxBytes} bytes`);
  return out;
}
