/** Resource Broker policy + fetcher. Relative, protocol-relative and scheme-less references never reach the host origin. */
export interface ResourcePolicyV2 {
  schemes: string[];                 // default ['https']
  origins?: string[];                // exact origins ("https://cdn.example"); omitted = any public https host
  maxBytes: number; maxCount: number; timeoutMs: number;
  mime: Record<'image' | 'video' | 'audio', RegExp[]>;
  allowPrivateAddresses?: boolean;
}
export const DEFAULT_RESOURCE_POLICY: ResourcePolicyV2 = {
  schemes: ['https'], maxBytes: 4 * 1024 * 1024, maxCount: 64, timeoutMs: 8000,
  mime: { image: [/^image\/(png|jpe?g|gif|webp|avif)$/], video: [/^video\/(mp4|webm)$/], audio: [/^audio\/(mpeg|ogg|wav|webm)$/] },
};
const PRIVATE = /^(localhost|.*\.localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1?\]?$|\[?f[cd][0-9a-f]{2}:|\[?fe80:)/i;

export function checkResourceUrl(raw: string, p: ResourcePolicyV2): { ok: true; url: URL } | { ok: false; reason: string } {
  if (/^\s*\/\//.test(raw)) return { ok: false, reason: 'protocol-relative reference' };
  let u: URL; try { u = new URL(raw); } catch { return { ok: false, reason: 'not an absolute URL' }; }
  const scheme = u.protocol.slice(0, -1);
  if (!p.schemes.includes(scheme)) return { ok: false, reason: `scheme ${scheme} not allowed` };
  if (u.username || u.password) return { ok: false, reason: 'credentials in URL' };
  if (p.origins && !p.origins.includes(u.origin)) return { ok: false, reason: 'origin not allowed' };
  if (!p.allowPrivateAddresses && PRIVATE.test(u.hostname)) return { ok: false, reason: 'private address' };
  return { ok: true, url: u };
}

export class ResourceBroker {
  private counts = new Map<string, number>();
  constructor(private policy: ResourcePolicyV2 = DEFAULT_RESOURCE_POLICY, private fetcher: typeof fetch = (...a) => fetch(...a)) {}
  release(instanceId: string) { this.counts.delete(instanceId); }
  async get(instanceId: string, rawUrl: string, kind: 'image' | 'video' | 'audio', signal?: AbortSignal): Promise<{ mime: string; bytes: ArrayBuffer }> {
    const p = this.policy, c = checkResourceUrl(rawUrl, p);
    if (!c.ok) throw new Error(c.reason);
    const n = (this.counts.get(instanceId) ?? 0) + 1;
    if (n > p.maxCount) throw new Error('resource count limit');
    this.counts.set(instanceId, n);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), p.timeoutMs);
    signal?.addEventListener('abort', () => ctl.abort(), { once: true });
    try {
      const res = await this.fetcher(c.url.href, { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'manual', cache: 'no-store', mode: 'cors', signal: ctl.signal });
      if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) throw new Error('redirects are not followed');
      if (!res.ok) throw new Error(`status ${res.status}`);
      const mime = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
      if (!p.mime[kind].some((r) => r.test(mime))) throw new Error(`content type ${mime || 'unknown'} not allowed`);
      const declared = Number(res.headers.get('content-length') ?? 0);
      if (declared > p.maxBytes) throw new Error('resource too large');
      const reader = res.body?.getReader(); const chunks: Uint8Array[] = []; let total = 0;
      if (!reader) throw new Error('no body');
      for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.byteLength; if (total > p.maxBytes) { ctl.abort(); throw new Error('resource too large'); } chunks.push(value); }
      const out = new Uint8Array(total); let o = 0; for (const ch of chunks) { out.set(ch, o); o += ch.byteLength; }
      return { mime, bytes: out.buffer };
    } finally { clearTimeout(timer); }
  }
}
