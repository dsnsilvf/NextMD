import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { METHODS, METHOD_NAMES } from '../packages/runtime/src/methods';

const reg = createDefaultRegistry();
const ev = (expr: string, state = '') => {
  const c = compile(`${state}\n@state out = null\n@button("x", click=out = ${expr})`, reg);
  const rt = createRuntime(c.document, reg);
  const find = (ns: any[]): any => { for (const n of ns) { if (n.name === 'button') return n; const r = find(n.children ?? []); if (r) return r; } };
  find(rt.render().nodes).props.click();
  const d = rt.render().diagnostics;
  return { v: rt.snapshot().state.out, errs: d.filter((x) => x.severity === 'error').map((x) => x.code), msgs: d.map((x) => x.code + ':' + x.message) };
};
const check = (expr: string, state = '') => compile(`${state}\n@state out = null\n@button("x", click=out = ${expr})`, reg).diagnostics.map((d) => `${d.severity}:${d.code}`);
const S = '@state s = "  Hello@World.com "\n@state l = [1, 2, 3, 4]';

describe('familiar method calls are lowered onto the registered operations', () => {
  it('every allowlisted method gives the same result as its namespaced form', () => {
    const pairs: [string, string][] = [
      ['s.includes("@")', 'str.includes(s, "@")'], ['s.startsWith("  H")', 'str.startsWith(s, "  H")'], ['s.endsWith("m ")', 'str.endsWith(s, "m ")'],
      ['s.trim()', 'str.trim(s)'], ['s.toLowerCase()', 'str.lower(s)'], ['s.toUpperCase()', 'str.upper(s)'], ['s.slice(2, 7)', 'str.slice(s, 2, 7)'],
      ['s.split("@")', 'str.split(s, "@")'], ['s.replaceAll("o", "0")', 'str.replace(s, "o", "0")'],
      ['l.includes(3)', 'list.includes(l, 3)'], ['l.slice(1, 3)', 'list.slice(l, 1, 3)'], ['l.join("-")', 'list.join(l, "-")'],
    ];
    for (const [a, b] of pairs) { const x = ev(a, S), y = ev(b, S); expect(x.errs, a).toEqual([]); expect(x.v, a).toEqual(y.v); }
  });
  it('JavaScript-familiar semantics', () => {
    expect(ev('s.replace("o", "0")', S).v).toBe('  Hell0@World.com ');   // first occurrence only
    expect(ev('s.replaceAll("o", "0")', S).v).toBe('  Hell0@W0rld.c0m ');
    expect(ev('l.join()', S).v).toBe('1,2,3,4');
    expect(ev('l.at(-1)', S).v).toBe(4);
    expect(ev('l.at(9)', S).v).toBe(null);
    expect(ev('s.trim().toLowerCase().includes("hello")', S).v).toBe(true);
    expect(ev('s.length', S).v).toBe(18);
    expect(ev('"abc".toUpperCase()').v).toBe('ABC');
    expect(ev('"ünï".toUpperCase()').v).toBe('ÜNÏ');
    expect(ev('"".trim()').v).toBe('');
    expect(ev('[].join()').v).toBe('');
    expect(ev('s.includes("")', S).v).toBe(true);
  });
  it('the Phase 2.7.4.2 holdout shape works: disabled until "@" and 8 chars', () => {
    expect(ev('!email.includes("@") || len(pw) < 8', '@state email = "a@b"\n@state pw = "12345678"').v).toBe(false);
    expect(ev('!email.includes("@") || len(pw) < 8', '@state email = "ab"\n@state pw = "12345678"').v).toBe(true);
  });
  it('invalid use is an error, not a coercion', () => {
    expect(ev('s.includes(5)', S).errs).toContain('function-error');
    expect(ev('s.slice("a")', S).errs).toContain('function-error');
    expect(ev('s.split()', S).errs).toContain('function-error');
    expect(ev('s.nope()', S).msgs.join()).toMatch(/unknown-method.*Unknown string method "nope"/);
    expect(ev('s.incldes("@")', S).msgs.join()).toMatch(/Did you mean "includes"/);
    expect(ev('l.toUpperCase()', S).errs).toContain('unknown-method');
    expect(ev('n.toFixed(2)', '@state n = 3').errs.length).toBeGreaterThan(0);   // numbers have no methods
  });
  it('static diagnostics come before running anything', () => {
    expect(check('s.includes("@")', S)).toEqual([]);
    expect(check('s.incldes("@")', S)).toContain('error:unknown-method');
    expect(check('s.push(1)', S)).toContain('error:unknown-method');
    expect(check('l.toUpperCase()', S)).toContain('error:invalid-receiver');
    expect(check('s.includes()', S)).toContain('error:argument-count');
    expect(check('str.incldes(s, "@")', S)).toContain('error:unknown-function');   // namespaces unchanged
    expect(check('str.includes(s, "@")', S)).toEqual([]);
  });
});

describe('method dispatch cannot reach the host (adversarial)', () => {
  const evil = ['s.constructor("return 1")()', 's.constructor', 's.__proto__', 's["constructor"]("x")', 'l.constructor.constructor("x")()', 's.toString()', 's.valueOf()', 's.hasOwnProperty("a")', 's.toLocaleString()', 'l.map(x)', 'l.filter(x)', 'l.push(1)', 'l.concat(l)', 's.charAt(0)', 's.repeat(1000000)', 's.padStart(99999999, "x")', 'l.constructor', 'globalThis.process', 's.call(1)', 's.includes.call(s, "a")', 's["includes"]("a")', '(s.includes)("a")'];
  it('none of these execute host behaviour', () => {
    for (const x of evil) {
      let r: ReturnType<typeof ev> | undefined; expect(() => { r = ev(x, S + '\n@state x = 1'); }, x).not.toThrow();
      // outcome is either a diagnostic error or an inert value, never a host function result
      const bad = r!.v !== null && typeof r!.v !== 'string' && typeof r!.v !== 'number' && typeof r!.v !== 'boolean' && !Array.isArray(r!.v);
      expect(bad, x + ' => ' + JSON.stringify(r!.v)).toBe(false);
      expect(r!.v === 1 || r!.v === 'x' || (typeof r!.v === 'string' && r!.v.length > 1000), x).toBe(false);
    }
  });
  it('the allowlist is exactly the documented table and every row points at a registered operation', () => {
    expect(METHODS.length).toBe(14);
    expect(METHOD_NAMES).toEqual(expect.arrayContaining(['includes', 'startsWith', 'endsWith', 'trim', 'toLowerCase', 'toUpperCase', 'slice', 'split', 'replace', 'replaceAll', 'at', 'join']));
    for (const m of METHODS) expect(() => ev(`${m.receiver === 'string' ? '"abc"' : '[1,2]'}.${m.name}(${m.args.slice(0, m.min).map((a) => (a === 'string' ? '"a"' : '1')).join(',')})`)).not.toThrow();
  });
  it('resource limits still apply to method results', () => {
    const big = '@state s = list.join(list.range(20000), "")';   // ≈ 88k characters, under the 100k string limit
    const r = ev('s.replaceAll("1", "1111111")', big);
    expect(r.errs.some((c) => c === 'limit-string' || c === 'limit-operations' || c === 'limit-steps' || c === 'function-error')).toBe(true);
    expect(ev('s.split("")', big).errs.length).toBeGreaterThan(0);   // 88k parts exceeds the list limit
  });
});

describe('silent interpolation trap (2.7.4.1) is now diagnosed', () => {
  it('warns on {{ }} inside a string argument, with the equivalent expression', () => {
    const d = compile('@state n = 2\n@badge("Cart: {{ n }}")', reg).diagnostics.filter((x) => x.code === 'interpolation-in-string');
    expect(d).toHaveLength(1); expect(d[0]!.severity).toBe('warning'); expect(JSON.stringify(d[0])).toMatch(/Cart: \\"\s\+ n/);
  });
  it('does not fire for Markdown interpolation or ordinary strings', () => {
    expect(compile('@state n = 2\nTotal: {{ n }}\n@badge("Cart")\n@badge("a { b }")', reg).diagnostics.filter((x) => x.code === 'interpolation-in-string')).toHaveLength(0);
  });
});
