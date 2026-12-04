// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { complete, createHost } from '@nextmd/host';

const nm = createHost({ security: { profile: 'trusted' } } as never);
const diags = (src: string) => { const i = nm.create({ source: src } as never); const d = [...i.diagnostics, ...i.runtime.render().diagnostics]; i.destroy(); return d; };
const at = (src: string) => { const o = src.indexOf('|'); return complete(nm.registry, src.replace('|', ''), o); };
const labels = (src: string) => at(src).items.map((i) => i.label);

describe('§21 "did you mean" covers components, props, enum values, breakpoints, variants and named styles', () => {
  it('unknown component / property (existing behaviour kept)', () => {
    expect(diags('@buton("x")').find((d) => d.code === 'unknown-component')!.hint).toBe('Did you mean "@button"?');
    expect(diags('@button("x", varient=ghost)').find((d) => d.code === 'unknown-prop')!.hint).toBe('Did you mean "variant"?');
  });
  it('enum value typo', () => {
    const d = diags('@badge("x", tone=sucess)').find((x) => x.code === 'invalid-value');
    if (d) expect(d.hint).toMatch(/Did you mean "success"\?/);
    expect(diags('@box(align=cente) {\n  a\n}').find((x) => x.code === 'invalid-value')?.hint).toBe('Did you mean "center"?');
  });
  it('breakpoint typo', () => { expect(diags('@grid(mdd.cols=1, cols=2) {\n  a\n}').find((d) => d.code === 'unknown-breakpoint')!.hint).toMatch(/Did you mean "md"\?/); });
  it('variant and style typos', () => {
    const v = '@variant(button.ghost) {\n  bg: none\n}\n@style(hero) {\n  bg: red\n}\n';
    expect(diags(v + '@button("x", variant="gost")').find((d) => d.code === 'unknown-variant')!.hint).toBe('Did you mean "ghost"?');
    expect(diags(v + '@box(style="heroo") {\n  a\n}').find((d) => d.code === 'unknown-style')!.hint).toBe('Did you mean "hero"?');
  });
  it('nothing close → no misleading suggestion', () => { expect(diags('@qqqqqqqq').find((d) => d.code === 'unknown-component')!.hint).not.toMatch(/Did you mean/); });
});

describe('§21 autocomplete (pure, bounded, works on documents that do not parse)', () => {
  it('@ completes components and directives; prefix filters; declared @component names included', () => {
    expect(labels('@but|')).toContain('button');
    expect(labels('@com|')).toEqual(expect.arrayContaining(['component']));
    expect(labels('@component Card(t) {\n  x\n}\n@Ca|')).toContain('Card');
    const r = at('text @bu|'); expect(r.from).toBe(6); expect(r.to).toBe(8);
  });
  it('inside parentheses completes property names, minus the ones already given, inserting `name=`', () => {
    const r = at('@button("Go", vari|'); expect(r.items.map((i) => i.label)).toContain('variant'); expect(r.items.find((i) => i.label === 'variant')!.insert).toBe('variant=');
    expect(labels('@button("Go", disabled=true, |')).not.toContain('disabled');
  });
  it('after `prop=` completes enum values, booleans, declared variants and styles', () => {
    expect(labels('@box(align=|')).toEqual(expect.arrayContaining(['start', 'center']));
    expect(labels('@button("x", disabled=t|')).toEqual(['true']);
    expect(labels('@variant(button.ghost) {\n  bg: none\n}\n@button("x", variant=|')).toContain('ghost');
    expect(labels('@style(hero) {\n  bg: red\n}\n@box(style=h|')).toContain('hero');
  });
  it('inside {{ }} completes declared state/computed names', () => {
    expect(labels('@state count = 0\n@computed total = count * 2\nValue {{ to|')).toEqual(['total']);
  });
  it('is bounded and total: hostile offsets, huge lines and empty input never throw', () => {
    expect(complete(nm.registry, '', 0).items).toEqual([]); expect(complete(nm.registry, '@b', 999).items.length).toBeGreaterThan(0); expect(complete(nm.registry, '@b', -5).items).toEqual([]);
    expect(complete(nm.registry, 'x'.repeat(100000) + '@', 100001).items).toEqual([]);
    expect(at('@|').items.length).toBeLessThanOrEqual(40);
  });
  it('works in strings and prose: no completions where none make sense', () => {
    expect(at('just some prose|').items).toEqual([]); expect(at('@button("hello @bu|').items).toEqual([]);
  });
});

describe('§18 component authoring diagnostics', () => {
  const C = '@component Card(title, n: number = 1) {\n  # {{ title }}\n  @slot\n}\n';
  it('parameter typo gets a suggestion; the list of parameters stays', () => {
    const d = diags(C + '@Card(titel="x") {\n  hi\n}').find((x) => x.code === 'unknown-prop')!;
    expect(d.hint).toMatch(/Did you mean "title"\?/); expect(d.hint).toMatch(/Parameters: title, n/);
  });
  it('duplicate parameters are an error', () => { expect(diags('@component Card(a, a) {\n  x\n}\n@Card(1, 2)').some((d) => d.code === 'duplicate-param')).toBe(true); });
  it('content passed to a component without @slot is reported (it would silently disappear)', () => {
    const d = diags('@component Plain(t) {\n  {{ t }}\n}\n@Plain("x") {\n  lost\n}').find((x) => x.code === 'unused-children');
    expect(d?.severity).toBe('warning'); expect(d?.message).toMatch(/no @slot/);
  });
  it('no false positives: @slot present (also inside @if/@for), or no content passed', () => {
    expect(diags(C + '@Card("x") {\n  hi\n}').some((d) => d.code === 'unused-children')).toBe(false);
    expect(diags('@component W(t) {\n  @if t {\n    @slot\n  } @else {\n    none\n  }\n}\n@W("x") {\n  hi\n}').some((d) => d.code === 'unused-children')).toBe(false);
    expect(diags('@component W(t) {\n  {{ t }}\n}\n@W("x")').some((d) => d.code === 'unused-children')).toBe(false);
  });
  it('introspection: schemas and completion expose what an author needs without parsing docs', () => {
    const b = nm.schemas().find((s) => s.name === 'button')!;
    expect(b.props.some((p) => p.name === 'variant')).toBe(true); expect(b.events).toContain('click');
    expect(nm.schemas('Visualization').every((s) => s.category === 'Visualization')).toBe(true);
  });
});
