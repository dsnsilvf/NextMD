import geistUrl from '../../../packages/renderer-react/fonts/Geist-latin.woff2?url';
/** Geist (SIL OFL) is served from the playground's own origin: no CDN, no data URI. The same bytes feed (a) this page, for in-realm renders, and (b) isolated views through `config.fonts` (the guest CSP forbids URL fonts). */
let bytes: Promise<ArrayBuffer | undefined> | undefined;
export const geistBytes = (): Promise<ArrayBuffer | undefined> => (bytes ??= fetch(geistUrl).then((r) => (r.ok ? r.arrayBuffer() : undefined)).catch(() => undefined));
export async function registerGeist(): Promise<void> { const b = await geistBytes(); if (b) { const f = new FontFace('Geist', b, { weight: '100 900' }); document.fonts.add(f); await f.load().catch(() => undefined); } }
