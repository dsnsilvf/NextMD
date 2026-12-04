import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { checkUrl } from '@nextmd/core';

const registry = createDefaultRegistry();
const evalIn = (expr: string, limits = {}) => {
  const c = compile(`@computed r = ${expr}\n@metric("r", r)`, registry);
  const rt = createRuntime(c.document, registry, { limits });
  return { snap: rt.snapshot().computed.r, diags: [...c.diagnostics, ...rt.render().diagnostics] };
};
describe('expression sandbox', () => {
  it('has no access to prototypes or globals', () => {
    for (const e of ['constructor', 'globalThis', 'process', 'window', 'this', '"a".constructor', '[].constructor', '{}.__proto__', 'format.constructor', 'format["__proto__"]'])
      expect(evalIn(e).diags.some((d) => d.severity === 'error'), e).toBe(true);
  });
  it('rejects eval-like and arbitrary calls', () => {
    for (const e of ['eval("1")', 'Function("return 1")()', '"a".toUpperCase()', '[1].map(x)', 'format.currency.constructor("x")'])
      expect(evalIn(e).diags.some((d) => d.severity === 'error'), e).toBe(true);
  });
  it('limits execution steps, string and list sizes', () => {
    const big = Array.from({ length: 40 }, () => '1').join('+');
    expect(evalIn(big, { maxSteps: 30 }).diags.some((d) => d.code === 'limit-steps')).toBe(true);
    expect(evalIn('range(100000)').diags.some((d) => d.severity === 'error')).toBe(true);
    expect(evalIn('"x" * 5').diags.some((d) => d.severity === 'error')).toBe(true);
    expect(evalIn('2 ** 99999').diags.some((d) => d.severity === 'error')).toBe(true);
  });
  it('handles circular computed at runtime without hanging', () => {
    const c = compile('@computed a = b\n@computed b = a\n@metric("x", a)', registry);
    const rt = createRuntime(c.document, registry);
    expect(String(rt.snapshot().computed.a)).toContain('Circular');
    expect(rt.render().diagnostics.some((d) => d.code === 'circular')).toBe(true);
  });
  it('limits loops, nesting and component recursion', () => {
    const c = compile('@for i in range(5000) {\n  @badge(i)\n}', registry);
    const r = createRuntime(c.document, registry, { limits: { maxIterations: 50 } }).render();
    expect(r.nodes.length).toBe(50);
    expect(r.diagnostics.some((d) => d.code === 'limit-iterations')).toBe(true);
    const rec = compile('@component A() {\n  @A\n}\n@A', registry);
    const rr = createRuntime(rec.document, registry).render();
    expect(rr.diagnostics.some((d) => d.code === 'render-error')).toBe(true);
    const fork = compile('@component A() {\n  @for i in range(10) {\n    @A\n  }\n}\n@A', registry);
    const t0 = Date.now();
    const fr = createRuntime(fork.document, registry, { limits: { maxNodes: 2000 } }).render();
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(fr.nodes.length).toBeLessThan(5000);
  });
  it('prevents prototype pollution through assignment', () => {
    const c = compile('@state o = {}\n@button("x", click=o.__proto__ = 1)\n@button("y", click=o["constructor"] = 1)', registry);
    expect(c.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const rt = createRuntime(c.document, registry);
    rt.render().nodes.forEach((n) => n.type === 'element' && (n.props.click as () => void)());
    expect(rt.render().diagnostics.filter((d) => d.code === 'blocked-key').length).toBeGreaterThan(0);
    expect(({} as Record<string, unknown>).constructor).toBe(Object);
  });
  it('events cannot assign to non-state', () => {
    const c = compile('@computed a = 1\n@button("x", click=a = 2)', registry);
    expect(c.diagnostics.some((d) => d.code === 'assign-not-state')).toBe(true);
  });
  it('survives hostile / malformed input without throwing', () => {
    const junk = ['@', '@@@', '@(', '@a(((', '{{', '{{ }}', '@state', '@for', '@if', '\t\t@x', '@card(' + '"'.repeat(100), '\u0000@card', '@card\n' + ' '.repeat(5000) + 'x', '@if ' + '('.repeat(500), '@a.b.c.d(1,2,3)'];
    for (const j of junk) expect(() => { const c = compile(j, registry); createRuntime(c.document, registry).render(); }, JSON.stringify(j.slice(0, 20))).not.toThrow();
  });
});
describe('url policy', () => {
  it('handles scheme smuggling', () => {
    expect(checkUrl('java\nscript:alert(1)', 'link').ok).toBe(false);
    expect(checkUrl(' JaVaScRiPt:alert(1)', 'link').ok).toBe(false);
    expect(checkUrl('data:text/html;base64,AAAA', 'media').ok).toBe(false);
    expect(checkUrl('//evil.test/x.png', 'media').ok).toBe(false);
    expect(checkUrl('/local.png', 'media').ok).toBe(true);
    expect(checkUrl('https://x.test/y', 'link').ok).toBe(true);
  });
});
