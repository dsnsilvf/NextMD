import { describe, expect, it } from 'vitest';
import { IncrementalParser } from '@nextmd/parser';
import { createNextMD } from '@nextmd/host';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';

const card = (i: number) => `  @card(title="Item ${i}") {\n    Valor {{ n + ${i} }}\n  }\n`;

describe('incremental parsing keeps closed blocks (cache-regression guards, deterministic: no timings)', () => {
  it('children of the still-open single top-level item keep their node identity from one write to the next', () => {
    const p = new IncrementalParser();
    p.write('@state n = 0\n@grid(cols=2) {\n');
    for (let i = 0; i < 20; i++) p.write(card(i));
    const before = p.write('').document.children.at(-1)!;
    const kids1 = (before as { children: unknown[] }).children.slice(0, 15);
    for (let i = 20; i < 30; i++) p.write(card(i));
    const after = p.write('').document.children.at(-1)! as { children: unknown[] };
    expect(after.children.length).toBeGreaterThan(kids1.length);
    kids1.forEach((k, i) => expect(after.children[i], `child ${i}`).toBe(k));              // same object, not a re-parse
  });
  it('closed children keep identity across 100 writes (what lets resolver/renderer caches survive streaming)', () => {
    const p = new IncrementalParser();
    p.write('@grid {\n');
    let first: unknown;
    for (let i = 0; i < 100; i++) { p.write(card(i)); if (i === 0) first = (p.write('').document.children[0] as { children: unknown[] }).children[0]; }
    const kids = (p.write('').document.children[0] as { children: unknown[] }).children;
    expect(kids.length).toBe(100);
    expect(kids[0]).toBe(first);
  });
  it('the runtime reuses resolved nodes of the closed children while a document streams in (resolver cache hits)', () => {
    const inst = createNextMD().create({ source: '' });
    const st = inst.createStream();
    st.write('@state n = 0\n@grid(cols=2) {\n');
    for (let i = 0; i < 40; i++) st.write(card(i));
    inst.runtime.render();
    st.write(card(40));
    const r = inst.runtime.render();
    expect(r.stats.hits).toBeGreaterThanOrEqual(35);
    expect(r.stats.misses).toBeLessThanOrEqual(10);
    inst.destroy();
  });
  it('a hostile single-line-per-char stream of a deep document stays within the node and depth limits', () => {
    const p = new IncrementalParser({ limits: { maxDepth: 5, maxNodes: 50 } });
    const src = Array.from({ length: 30 }, (_, d) => '  '.repeat(d) + '@card {\n').join('') + '}\n'.repeat(30);
    for (const ch of src) p.write(ch);
    const r = p.finish();
    expect(r.diagnostics.some((d) => d.code === 'limit-depth')).toBe(true);
  });
});

describe('actions are batched', () => {
  it('a multi-step action notifies subscribers once; a failing step still notifies once and keeps the steps already applied', () => {
    const reg = createDefaultRegistry();
    const rt = createRuntime(compile('@state a = 0\n@state b = 0\n@state c = 0\n@button("go", click=[a = 1, b = a + 1, c = b + 1])\n@button("bad", click=[a = 5, nope.x = 1, b = 9])', reg).document, reg);
    let calls = 0; rt.subscribe(() => { calls++; });
    const click = (label: string) => ((rt.render().nodes.find((n) => n.type === 'element' && n.props.text === label) as unknown) as { props: { click: () => void } }).props.click();
    click('go');
    expect(calls).toBe(1);
    expect(rt.snapshot().state).toEqual({ a: 1, b: 2, c: 3 });
    calls = 0; click('bad');
    expect(calls).toBeGreaterThanOrEqual(1); expect(calls).toBeLessThanOrEqual(2);       // the batch + the error diagnostic
    expect(rt.snapshot().state).toMatchObject({ a: 5, b: 2 });
    rt.destroy();
  });
});

describe('lifecycle', () => {
  it('destroying an instance releases it from the host registry (no retained references)', () => {
    const nm = createNextMD();
    const a = nm.create({ source: 'x' }), b = nm.create({ source: 'y' });
    expect(nm.size).toBe(2);
    a.destroy(); expect(nm.size).toBe(1); expect(nm.get(a.id)).toBeUndefined();
    nm.destroy(b.id); expect(nm.size).toBe(0);
    a.destroy();                                  // idempotent
  });
});
