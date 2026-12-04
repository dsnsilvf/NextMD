// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

const host = createHost({ legacyUnrestricted: true });
const show = (source: string) => { const inst = host.create({ source }); const { container } = render(createElement(NextMDView, { runtime: inst.runtime })); return { inst, container, codes: inst.runtime.render().diagnostics.map((d) => d.code) }; };
const PANEL = '@component Panel(title: string, tone: string = "info") {\n  @card {\n    @slot(header, accepts="badge,heading") {\n      @badge("default header")\n    }\n    @slot(required=true)\n    @slot(footer, max=1)\n  }\n}\n';

describe('typed slots', () => {
  it('named slots receive @fill content; the default slot receives the rest; defaults appear when unfilled', () => {
    const r = show(PANEL + '@Panel("T") {\n  @fill(header) {\n    @badge("custom")\n  }\n  Corpo\n  @fill(footer) {\n    Rodapé\n  }\n}');
    expect(r.container.textContent).toContain('custom'); expect(r.container.textContent).toContain('Corpo'); expect(r.container.textContent).toContain('Rodapé');
    expect(r.container.textContent).not.toContain('default header');
    const d = show(PANEL + '@Panel("T") {\n  Corpo\n}');
    expect(d.container.textContent).toContain('default header');
  });
  it('required slot, unknown fill, duplicate fill, wrong content type and cardinality are diagnosed (not silently ignored)', () => {
    expect(show(PANEL + '@Panel("T")').codes).toContain('missing-slot');
    expect(show(PANEL + '@Panel("T") {\n  x\n  @fill(nope) {\n    y\n  }\n}').codes).toContain('unknown-slot');
    expect(show(PANEL + '@Panel("T") {\n  x\n  @fill(footer) {\n    a\n  }\n  @fill(footer) {\n    b\n  }\n}').codes).toContain('duplicate-fill');
    const bad = show(PANEL + '@Panel("T") {\n  x\n  @fill(header) {\n    @button("no")\n  }\n}');
    expect(bad.codes).toContain('slot-rejects-content'); expect(bad.container.querySelector('button')).toBeNull();
    expect(show(PANEL + '@Panel("T") {\n  x\n  @fill(footer) {\n    @badge("a")\n    @badge("b")\n  }\n}').codes).toContain('slot-too-many');
    expect(show('@fill(x) {\n  y\n}').codes).toContain('fill-outside-call');
  });
  it('typed params are enforced; slot content is scoped to the CALLER (no access to component locals) and cannot widen capabilities', () => {
    expect(show(PANEL + '@Panel(5) {\n  x\n}').codes).toContain('bad-param');
    const r = show('@component Box(secret: string = "S3CR3T") {\n  @card {\n    @slot\n  }\n}\n@Box {\n  @badge("{{ secret }}")\n}');
    expect(r.container.textContent).not.toContain('S3CR3T');
    const locked = createHost({ security: { profile: 'untrusted' } }).create({ source: '@component C() {\n  @slot\n}\n@state n = 0\n@C {\n  @button("go", click=n = n + 1)\n}' });
    const { container } = render(createElement(NextMDView, { runtime: locked.runtime }));
    (container.querySelector('button') as HTMLButtonElement).click();
    expect(locked.runtime.snapshot().state.n).toBe(0);      // untrusted + locked: slot content gains no privileges
  });
});
