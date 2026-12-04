// @vitest-environment happy-dom
// Seeded property tests (FUZZ_SEED / FUZZ_RUNS). Each property has an oracle or an invariant, and a positive control proves the harness reaches the feature.
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { CapabilityBroker, ResourceBroker, checkResourceUrl, DEFAULT_RESOURCE_POLICY, registerDefaultCapabilities, validate, checkData } from '@nextmd/isolated';
import { cleanup } from '../helpers/dom';
import { params, RUNS } from './gen';

afterEach(cleanup);

describe('fuzz: layouts (nested, hostile props) stay bounded and inert', () => {
  const comps = ['shell', 'sidebar', 'main', 'header', 'footer', 'navigation', 'toolbar', 'splitpane', 'scrollarea', 'layer', 'anchor', 'grid', 'row', 'stack', 'card', 'tabs', 'accordion'];
  const num = fc.oneof(fc.integer({ min: -1e6, max: 1e6 }), fc.constantFrom(0, -1, 1e9, 0.5), fc.constantFrom('"50%"', '"full"', '"abc"', '"1e999"', '"<x>"', '"url(x)"'));
  const prop = fc.tuple(fc.constantFrom('w', 'h', 'height', 'size', 'left', 'top', 'gap', 'cols', 'pad', 'z', 'min', 'max'), num);
  const ind = (k: string) => k.split('\n').map((l) => '  ' + l).join('\n');
  const build = (d: number): fc.Arbitrary<string> => fc.tuple(fc.constantFrom(...comps), fc.array(prop, { maxLength: 3 }), d === 0 ? fc.constant([] as string[]) : fc.array(fc.constantFrom(0).chain(() => build(d - 1)), { maxLength: 3 }))
    .map(([c, ps, kids]) => `@${c}(${ps.map(([k, v]) => `${k}=${v}`).join(', ')}) {\n${kids.length ? kids.map(ind).join('\n') : '  leaf'}\n}`);
  const node = build(4);
  it('renders without throwing, within time and node bounds, never producing script/event-handler attributes', () => {
    const h = createHost({ security: { profile: 'trusted' } } as never);
    let reached = 0;
    fc.assert(fc.property(fc.array(node, { minLength: 1, maxLength: 3 }), (docs) => {
      const src = docs.join('\n'); const t = performance.now();
      const inst = h.create({ source: src, limits: { maxNodes: 300 } } as never);
      const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
      expect(performance.now() - t).toBeLessThan(3000);
      expect(container.querySelectorAll('*').length).toBeLessThan(6000);
      expect(container.innerHTML).not.toMatch(/<script|\son[a-z]+=|javascript:/i);
      if (container.textContent?.includes('leaf')) reached++;
      cleanup();
    }), params(RUNS));
    expect(reached).toBeGreaterThan(0);        // positive control: documents did render their content
  }, 300000);
});

describe('fuzz: capability requests', () => {
  const name = fc.oneof(fc.constantFrom('events.emit', 'resources.fetch', 'constructor', '__proto__', 'toString', 'events.emit ', 'EVENTS.EMIT', ''), fc.string({ maxLength: 20 }));
  const payload = fc.anything({ maxDepth: 3 });
  it('a request succeeds only if: known, valid, lifecycle active, granted for its scope, and under the rate limit', async () => {
    let okCount = 0;
    await fc.assert(fc.asyncProperty(fc.array(fc.record({ n: name, ev: fc.oneof(fc.constantFrom('a.b', 'c.d'), fc.string({ maxLength: 12 })), grantScope: fc.constantFrom('a.b', '*', 'zzz', ''), granted: fc.boolean(), state: fc.constantFrom('active', 'locked', 'suspended', 'destroyed') as fc.Arbitrary<'active' | 'locked' | 'suspended' | 'destroyed'>, p: payload }), { minLength: 1, maxLength: 12 }), async (reqs) => {
      const calls: string[] = []; const b = new CapabilityBroker(); registerDefaultCapabilities(b, new ResourceBroker(), (e) => { calls.push(e.name); });
      for (const [i, r] of reqs.entries()) {
        const id = `i${i}`; if (r.granted && r.grantScope) b.grant('events.emit', r.grantScope, id);
        const before = calls.length;
        const res = await b.request({ documentId: 'd', instanceId: id, lifecycle: () => r.state }, r.n, { name: r.ev, payload: r.p, requestId: '1' });
        if (res.ok) { okCount++; expect(r.n).toBe('events.emit'); expect(r.state).toBe('active'); expect(r.granted).toBe(true); expect([ '*', r.ev ]).toContain(r.grantScope); expect(calls.length).toBe(before + 1); }
        else expect(calls.length).toBe(before);                               // a refusal never reaches the handler
      }
    }), params(RUNS));
    expect(okCount).toBeGreaterThan(0);        // positive control
  });
});

describe('fuzz: resource references vs the URL parser as oracle', () => {
  const host = fc.constantFrom('cdn.example', 'a.b.c', '127.0.0.1', '10.0.0.1', '192.168.1.1', '172.16.0.1', '169.254.169.254', 'localhost', '[::1]', 'x.local', 'metadata.internal', '0.0.0.0', '[fd00::1]', '[fe80::1]');
  const ref = fc.oneof(
    fc.tuple(fc.constantFrom('https', 'http', 'ftp', 'file', 'javascript', 'data', 'blob', 'HTTPS', 'ws'), fc.option(fc.constantFrom('u:p@', 'u@', ''), { nil: '' }), host, fc.constantFrom('', ':8080', ':443'), fc.constantFrom('', '/x.png', '/a/../b', '/%2e%2e/x', '?a=1', '#f')).map(([s, u, h, p, path]) => `${s}://${u}${h}${p}${path}`),
    fc.constantFrom('logo.png', '/api/x', '//evil.test/x', '\\\\evil\\x', ' https://cdn.example/x', 'https:/cdn.example/x', 'https:cdn.example', 'https://cdn.example\\@evil.test/', 'HtTpS://CDN.example/x', ''),
    fc.string({ maxLength: 30 }));
  it('accepts ONLY absolute https URLs without credentials whose normalized host is public (never relative, scheme-less, private or non-https)', () => {
    let accepted = 0;
    fc.assert(fc.property(ref, (r) => {
      const v = checkResourceUrl(r, DEFAULT_RESOURCE_POLICY);
      if (!v.ok) return;
      accepted++;
      const u = new URL(v.url.href);
      expect(u.protocol).toBe('https:'); expect(u.username + u.password).toBe(''); expect(r.trimStart().startsWith('//')).toBe(false);
      expect(/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[::1?\]|\[f[cd]|\[fe80)/i.test(u.hostname) || /\.(local|internal|localhost)$/.test(u.hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(u.hostname)).toBe(false);
    }), params(RUNS * 20));
    expect(accepted).toBeGreaterThan(0);       // positive control
  });
});

describe('fuzz: event payloads and protocol messages', () => {
  it('whatever validate() accepts is plain bounded data with the right envelope; hostile structures never throw', () => {
    let accepted = 0;
    const msg = fc.record({ v: fc.constantFrom(1, 2, 0, NaN), inst: fc.constantFrom('i', 'x', ''), seq: fc.oneof(fc.integer({ min: -2, max: 5 }), fc.double()), t: fc.constantFrom('emit', 'resource', 'ping', 'pong', 'ready', 'exec', 'violation', 'diagnostics', 'resize-request'), requestId: fc.string({ maxLength: 8 }), name: fc.string({ maxLength: 8 }), url: fc.string({ maxLength: 40 }), kind: fc.constantFrom('image', 'video', 'x'), n: fc.oneof(fc.integer(), fc.double()), width: fc.oneof(fc.integer(), fc.double()), height: fc.oneof(fc.integer(), fc.double()), payload: fc.anything({ maxDepth: 5, withBigInt: true, withNullPrototype: true, withObjectString: true }) }, { requiredKeys: ['t'] });
    fc.assert(fc.property(msg, (m) => {
      const v = validate(m, 'g2h', { inst: 'i', lastSeq: 0 });
      if (v.ok) { accepted++; expect((m as { v: number }).v).toBe(1); expect((m as { inst: string }).inst).toBe('i'); expect(checkData(m).ok).toBe(true); expect(Number.isInteger((m as { seq: number }).seq)).toBe(true); }
    }), params(RUNS * 30));
    expect(accepted).toBeGreaterThan(0);       // positive control
  });
});
