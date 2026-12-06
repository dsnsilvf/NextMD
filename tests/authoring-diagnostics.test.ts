import { describe, expect, it } from 'vitest';
import { createHost } from '@nextmd/host';

const diags = (s: string) => { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: s } as never); i.runtime.setSurface({ width: 800 }); return [...i.diagnostics, ...i.runtime.render().diagnostics] as { severity: string; code: string; message: string; hint?: string }[];
};
const one = (s: string, code: string) => diags(s).find((d) => d.code === code);

// Phase 2.7.4 — diagnostics derived from the raw 2.7.3 generation data (docs/phase-2.7.4/first-round-diagnostics.json).
describe('authoring diagnostics (real failure modes of AI-written documents)', () => {
  it('an invented property is STILL diagnosed (never silently ignored), now with the real alternative', () => {
    const d = one('@canvas(100,100) {\n  @circle(50, 50, 10, bg=red)\n}', 'unknown-prop')!;
    expect(d.severity).toBe('warning'); expect(d.message).toContain('"bg"'); expect(d.hint).toContain('"fill"');
  });
  it('@canvas(w=, h=) is accepted as width/height (no unknown-prop)', () => { expect(one('@canvas(w=100, h=100) {\n  @circle(50, 50, 10)\n}', 'unknown-prop')).toBeUndefined(); expect(one('@canvas(width=100, height=100) {\n  @circle(50, 50, 10)\n}', 'unknown-prop')).toBeUndefined(); });
  it('typos keep the closest-name suggestion', () => { expect(one('@row(gapp=3) {\n  @text("x")\n}', 'unknown-prop')!.hint).toBe('Did you mean "gap"?'); });
  it('justify=space-between explains the hyphen instead of only "undefined variable"', () => { expect(one('@row(justify=space-between) {\n  @text("a")\n}', 'undefined-variable')!.hint).toMatch(/hyphen is subtraction/); });
  it('component names used as variables are explained', () => { expect(one('@component Foo(a) {\n  @text(a)\n}\n@text(Foo + 1)', 'undefined-variable')!.hint).toContain('@Foo('); });
  it('an SVG-style points string explains the expected list', () => { const d = one('@canvas(100,100) {\n  @polygon(points="0,0 10,10 0,10")\n}', 'bad-prop')!; expect(d.message).toContain('list'); expect(d.message).toContain('not a string'); });
  it('@use of a local component explains direct calls', () => { expect(one('@component Foo(a) {\n  @text(a)\n}\n@use Foo("x")', 'bad-use')!.message).toContain('called directly'); });
  it('inline declarations in a @style/@theme block explain the one-per-line rule', () => { expect(one('@theme(t) {\n  @style(s) { bg: "#fff" }\n}', 'unexpected-text')!.hint).toContain('one per line'); });
  it('the hint for ordinary compact blocks is unchanged', () => { expect(one('@box { hi }', 'unexpected-text')!.hint).toContain('own line'); });
});
