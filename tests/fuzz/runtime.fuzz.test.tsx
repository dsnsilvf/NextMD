// @vitest-environment happy-dom
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { render, cleanup } from '@testing-library/react';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime, parsePatch, applyPatch } from '@nextmd/runtime';
import { createNextMD, sanitizeData } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { docSrc, exprSrc, params } from './gen';

const reg = createDefaultRegistry();
const protoSnapshot = () => JSON.stringify([Object.getOwnPropertyNames(Object.prototype).sort(), Object.getOwnPropertyNames(Array.prototype).sort(), Object.getOwnPropertyNames(Function.prototype).sort(), Object.getOwnPropertyNames(String.prototype).sort()]);
const BASE = protoSnapshot();
const prelude = '@state a = 1\n@state n = 3\n@state l = [3, 1, 2]\n@state o = { k: 1 }\n@state s = "txt"\n';

describe('runtime fuzz', () => {
  it('any expression renders without throwing, within budget, leaving no trace on built-in prototypes or the global object', () => {
    const before = Object.keys(globalThis).length;
    fc.assert(fc.property(exprSrc, (e) => {
      const c = compile(`${prelude}{{ ${e} }}\n@badge(${e})\n@progress(value=${e})\n@button("x", click=a = ${e})`, reg);
      const rt = createRuntime(c.document, reg, { limits: { maxOperations: 50_000 } });
      const t = performance.now();
      const r = rt.render();
      expect(Array.isArray(r.nodes)).toBe(true);
      // handlers may run too
      const btn = JSON.stringify(r.nodes, (k, v) => (typeof v === 'function' ? '[fn]' : v));
      void btn;
      for (const n of r.nodes) if (n.type === 'element' && n.name === 'button' && typeof n.props.click === 'function') (n.props.click as () => void)();
      rt.render();
      expect(performance.now() - t).toBeLessThan(2000);
      rt.destroy();
    }), params(300));
    expect(protoSnapshot()).toBe(BASE);
    expect(Object.keys(globalThis).length).toBe(before);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it('arbitrary documents compile and render; strict mode never renders a document with errors', () => {
    fc.assert(fc.property(docSrc, (src) => {
      const c = compile(src, reg);
      const rt = createRuntime(c.document, reg, { limits: { maxOperations: 100_000 } });
      expect(Array.isArray(rt.render().nodes)).toBe(true);
      rt.destroy();
      const nm = createNextMD();
      const inst = nm.create({ source: src, mode: 'strict' });
      if (inst.rejected) expect(inst.runtime.render().nodes.filter((n) => n.type === 'element').length).toBe(0);
      inst.destroy();
    }), params(150));
  });
  it('the React renderer survives arbitrary documents (no crash, no executable output)', () => {
    fc.assert(fc.property(docSrc, (src) => {
      const inst = createNextMD().create({ source: src, limits: { maxOperations: 100_000 } });
      const r = render(createElement(NextMDView, { runtime: inst.runtime }));
      expect(r.container.querySelector('script, iframe, object, embed')).toBeNull();
      r.container.querySelectorAll('*').forEach((el) => { for (const a of Array.from(el.attributes)) expect(a.name.startsWith('on')).toBe(false); });
      r.unmount(); inst.destroy(); cleanup();
    }), params(60));
  });
  it('patches: never throw, and a rejected patch leaves the document untouched (atomicity)', () => {
    const target = '@state a = 1\n@card(id="c") {\n  @text("x", id="t")\n}\n@badge("y", id="b")';
    const op = fc.oneof(
      fc.constantFrom('@remove(c)', '@remove(zzz)', '@set(b, text="z")', '@set(t, nope=1)', '@insert(into=c) {\n    @badge("n")\n}', '@insert(into=zzz) {\n    x\n}', '@move(t, into=t)', '@replace(b) {\n    @unknown()\n}', '@insert(after=b) {\n    @button("q", click=a = 2)\n}'),
      exprSrc.map((e) => `@set(b, text=${e})`),
      fc.string({ maxLength: 40 }),
    );
    fc.assert(fc.property(fc.array(op, { minLength: 1, maxLength: 6 }), (ops) => {
      const inst = createNextMD().create({ source: target });
      const before = inst.exportSource(), v = inst.version;
      const res = inst.applyPatch('@patch\n  ' + ops.join('\n  '));
      if (!res.ok) { expect(inst.exportSource()).toBe(before); expect(inst.version).toBe(v); }
      else expect(inst.version).toBe(v + 1);
      expect(inst.runtime.render().nodes).toBeDefined();
      const p = parsePatch(ops.join('\n'));
      expect(Array.isArray(p.patches)).toBe(true);
      void applyPatch; inst.destroy();
    }), params(150));
  });
  it('sanitizeData output is always plain, bounded JSON (no prototypes, getters, cycles, functions)', () => {
    const risky = fc.letrec((tie) => ({ v: fc.oneof({ maxDepth: 4, depthIdentifier: 'd' }, fc.string(), fc.double(), fc.boolean(), fc.constant(null), fc.constant(undefined), fc.constant(() => 1), fc.constant(Symbol('s')), fc.constant(10n),
      fc.array(tie('v'), { maxLength: 5 }), fc.dictionary(fc.constantFrom('a', 'b', '__proto__', 'constructor', 'prototype', 'toJSON'), tie('v'), { maxKeys: 4 })) })).v;
    fc.assert(fc.property(risky, (v) => {
      let out: unknown;
      try { out = sanitizeData(v); } catch (e) { expect(e).toBeInstanceOf(Error); return; }   // refusing (too deep / too big / cyclic) is a controlled outcome
      const text = JSON.stringify(out);
      expect(text === undefined || text.length < 200_000).toBe(true);
      const walk = (x: unknown): void => { if (x && typeof x === 'object') { expect([Object.prototype, Array.prototype, null]).toContain(Object.getPrototypeOf(x)); expect(Object.hasOwn(x, '__proto__')).toBe(false); Object.values(x).forEach(walk); } else expect(['string', 'number', 'boolean', 'undefined', 'object']).toContain(typeof x); };
      walk(out);
    }), params(300));
    const cyc: Record<string, unknown> = { a: 1 }; cyc.self = cyc;
    expect(() => sanitizeData(cyc)).toThrow(/nested|cycl|deep/i);          // refused, not looped over
  });
});
