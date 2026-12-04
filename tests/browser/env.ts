import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer, type Server } from 'node:http';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { bundle, buildGuestFull } from '../../scripts/build-guest';

export function chromiumPath(): string | undefined {
  const root = join(homedir(), '.cache/ms-playwright');
  if (!existsSync(root)) return undefined;
  for (const d of readdirSync(root).filter((x) => x.startsWith('chromium-')).sort().reverse()) { const p = join(root, d, 'chrome-linux64/chrome'); if (existsSync(p)) return p; const q = join(root, d, 'chrome-linux/chrome'); if (existsSync(q)) return q; }
  return undefined;
}
export const hasBrowser = !!chromiumPath();

export interface Env { browser: Browser; page: Page; guest: string; guestCss: string; server: Server; origin: string; hits: string[]; close(): Promise<void> }
/** Starts a host page on http://127.0.0.1 that records every request it receives (to prove nothing leaks to the host origin). */
export async function setup(): Promise<Env> {
  const hostJs = await bundle(new URL('./harness.ts', import.meta.url).pathname);
  const { js: guest, css: guestCss } = await buildGuestFull();
  const hits: string[] = [];
  const server = createServer((req, res) => {
    hits.push(req.url ?? '');
    if (req.url === '/host.js') { res.setHeader('content-type', 'text/javascript'); res.end(hostJs); return; }
    if (req.url === '/img.png') { res.setHeader('content-type', 'image/png'); res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')); return; }
    res.setHeader('content-type', 'text/html'); res.end('<!doctype html><body><div id="app"></div><script src="/host.js"></script>');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port, origin = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto(origin + '/');
  await page.evaluate(() => { (window as any).__cookie = (document.cookie = 'secret=host-cookie'); localStorage.setItem('hostKey', 'host-secret'); });
  return { browser, page, guest, guestCss, server, origin, hits, close: async () => { await browser.close(); server.close(); } };
}
