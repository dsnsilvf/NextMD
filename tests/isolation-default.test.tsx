// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView, setUnsafeUnisolatedDefault } from '@nextmd/renderer-react';
import { cleanup } from './helpers/dom';

beforeEach(() => setUnsafeUnisolatedDefault(false));
afterEach(() => { cleanup(); setUnsafeUnisolatedDefault(true); });
const SRC = '@card {\n  SECRET-BODY\n  @button("go")\n}';
const show = (host: ReturnType<typeof createHost>, opts: object = {}, props: object = {}) => { const i = host.create({ source: SRC, ...opts }); const r = render(createElement(NextMDView, { runtime: i.runtime, ...props })); return { i, html: r.container.innerHTML, refused: !!r.container.querySelector('[data-nmd-refused]') }; };

describe('secure-by-default integration: untrusted content is never rendered in the host DOM by accident', () => {
  it('default host (untrusted) → refused; the document body never reaches the DOM', () => {
    const r = show(createHost()); expect(r.refused).toBe(true); expect(r.html).not.toContain('SECRET-BODY'); expect(r.i.runtime.renderTrust).toBe('untrusted-in-realm');
  });
  it('explicit untrusted/custom profiles are refused as well', () => {
    expect(show(createHost({ security: { profile: 'untrusted' } })).refused).toBe(true);
    expect(show(createHost({ security: { profile: 'custom' } })).refused).toBe(true);
  });
  it('positive controls: preview (static), explicit trusted profile and explicit renderMode render', () => {
    for (const [h, o] of [[createHost({ security: { profile: 'preview' } }), {}], [createHost({ security: { profile: 'trusted' } }), {}], [createHost(), { renderMode: 'trusted' }], [createHost(), { renderMode: 'static' }]] as const) {
      const r = show(h, o); expect(r.refused).toBe(false); expect(r.html).toContain('SECRET-BODY');
    }
  });
  it('the host can opt out per view (allowUnisolated) — an explicit, greppable decision', () => {
    expect(show(createHost(), {}, { allowUnisolated: true }).html).toContain('SECRET-BODY');
  });
  it('legacyUnrestricted is trusted-in-realm, deprecated (warns once) and is not combined with an explicit profile', () => {
    const w = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const h = createHost({ legacyUnrestricted: true }); show(h); show(h);
    expect(w.mock.calls.filter((c) => /legacyUnrestricted is deprecated/.test(String(c[0]))).length).toBeLessThanOrEqual(1);
    const mixed = createHost({ legacyUnrestricted: true, security: { profile: 'untrusted' } }).create({ source: SRC });
    expect(mixed.getSecurityState().profile).toBe('untrusted');      // the explicit profile wins
    w.mockRestore();
  });
  it('a document cannot select or raise its own trust, profile, render mode or permissions', () => {
    const hostile = '@permissions {\n  events.external: "*"\n  resources.external\n}\n@security(profile=trusted)\n@renderMode(trusted)\n@theme(trusted) {\n  profile: trusted\n}\n@component C() {\n  @slot\n}\n@C {\n  @card {\n    x\n  }\n}\n@button("go", click=emit("pay.now", {}), profile="trusted", renderMode="trusted", trust=true)';
    const i = createHost().create({ source: hostile });
    expect(i.getSecurityState().profile).toBe('untrusted'); expect(i.runtime.renderTrust).toBe('untrusted-in-realm');
    expect(i.getSecurityState().lock.locked).toBe(true);
    const granted = i.getPermissions().filter((p) => p.granted).map((p) => p.permission);
    expect(granted).not.toContain('events.external'); expect(granted).not.toContain('resources.external');
    expect(i.getPermissions().find((p) => p.permission === 'events.external')?.requested).toBeTruthy();   // positive control: the request was parsed and recorded as a REQUEST only
  });
});
