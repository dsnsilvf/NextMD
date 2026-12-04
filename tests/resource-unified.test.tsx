// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { createHost, ResourceBroker } from '@nextmd/host';
import { DEFAULT_RESOURCE_POLICY } from '@nextmd/core';
import { NextMDView } from '@nextmd/renderer-react';
import { cleanup } from './helpers/dom';

afterEach(cleanup);
const PNG = new Uint8Array([137, 80, 78, 71]);
const mkFetch = (res: { status?: number; ct?: string; log?: string[] }): typeof fetch => (async (url: string) => { res.log?.push(String(url)); return { ok: (res.status ?? 200) < 300, status: res.status ?? 200, type: 'basic', headers: { get: (k: string) => (k === 'content-type' ? res.ct ?? 'image/png' : null) }, body: { getReader: () => { let d = false; return { read: async () => (d ? { done: true, value: undefined } : ((d = true), { done: false, value: PNG })) }; } } }; }) as never;
const run = async (res: Parameters<typeof mkFetch>[0], src = '@image("https://cdn.example/x.png", alt="x")') => {
  const host = createHost({ security: { profile: 'trusted', permissions: { 'resources.external': 'allow' } }, resources: { allowExternal: true }, resourceBroker: new ResourceBroker({ ...DEFAULT_RESOURCE_POLICY }, mkFetch(res)) } as never);
  const inst = host.create({ source: src }); inst.unlock();
  const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
  return container;
};
describe('one Resource Broker policy for trusted and isolated modes', () => {
  it('an allowed https image is fetched by the broker and shown as blob: (the third party is never contacted by the page)', async () => {
    const log: string[] = []; const c = await run({ log });
    await waitFor(() => expect(c.querySelector('img')?.getAttribute('src') ?? '').toMatch(/^blob:/));
    expect(log).toEqual(['https://cdn.example/x.png']);
    expect(c.innerHTML).not.toContain('cdn.example');
  });
  it('negative controls: wrong content type and redirects are refused, nothing is shown', async () => {
    for (const bad of [{ ct: 'text/html' }, { status: 302 }]) {
      const log: string[] = []; const c = await run({ ...bad, log });
      await waitFor(() => expect(log.length).toBeGreaterThan(0));                       // the request DID reach the broker (control)
      await new Promise((r) => setTimeout(r, 50));
      expect(c.querySelector('img[src^="blob:"]')).toBeNull(); expect(c.innerHTML).not.toContain('cdn.example');
    }
  });
  it('private addresses and relative references never reach the fetcher', async () => {
    const log: string[] = []; await run({ log }, '@image("https://127.0.0.1/x.png")\n@image("/api/secret")\n@image("//evil.test/x.png")');
    await new Promise((r) => setTimeout(r, 80)); expect(log).toEqual([]);
  });
});
