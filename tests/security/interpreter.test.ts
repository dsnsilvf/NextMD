import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';

const reg = createDefaultRegistry();
/** Evaluates `expr` through a button action that stores the result in `out`; returns value and error codes. */
function run(expr: string, state = '', action = `out = ${expr}`) {
  const c = compile(`${state}\n@state out = null\n@button("x", click=${action})`, reg);
  const rt = createRuntime(c.document, reg);
  const find = (ns: any[]): any => { for (const n of ns) { if (n.name === 'button') return n; const r = find(n.children ?? []); if (r) return r; } };
  find(rt.render().nodes).props.click();
  const diags = [...c.diagnostics, ...rt.render().diagnostics].filter((d) => d.severity === 'error').map((d) => d.code);
  return { v: rt.snapshot().state.out, diags, rt };
}
const evalOnly = (expr: string, state = '') => {
  const c = compile(`${state}\n@metric("m", ${expr})`, reg);
  const rt = createRuntime(c.document, reg);
  const m = (function f(ns: any[]): any { for (const n of ns) { if (n.name === 'metric') return n; const r = f(n.children ?? []); if (r) return r; } })(rt.render().nodes);
  return { v: m?.props.value, diags: [...c.diagnostics, ...rt.render().diagnostics].filter((d) => d.severity === 'error').map((d) => d.code) };
};

describe('interpreter: no path to the JavaScript environment', () => {
  const ESCAPES = [
    'constructor', 'constructor.constructor', '__proto__', 'prototype', 'toString', 'valueOf', 'hasOwnProperty', 'globalThis', 'window', 'process', 'require', 'Function', 'eval', 'this', 'self', 'import',
    'round.constructor', 'round.name', 'round.fn', 'round.call', 'list.push.constructor', 'list.constructor', 'math.constructor', 'str.upper.fn', 'format.__proto__',
    'xs.constructor', 'xs.__proto__', 'xs["constructor"]', 'xs["__proto__"]', 'xs[0].constructor', 'o.constructor', 'o["constructor"]["constructor"]', 'o?.constructor', 'o.toString', 'o.hasOwnProperty',
    's.constructor', '"abc".constructor', '"abc".length.constructor', '(1).constructor', 'true.constructor', 'xs.map', 'xs.push', 'xs.length.constructor', 'o.__defineGetter__',
  ];
  const STATE = '@state xs = [1, 2]\n@state o = { a: 1 }\n@state s = "abc"';
  for (const e of ESCAPES) {
    it(`cannot reach the host through \`${e}\``, () => {
      const r = evalOnly(e, STATE);
      // either an error, or a harmless null — never a function/object from the JS environment
      const harmless = r.v === null || r.v === undefined || typeof r.v === 'number' || typeof r.v === 'string' || r.v === true;
      expect(r.diags.length > 0 || harmless).toBe(true);
      expect(typeof r.v === 'function').toBe(false);
    });
  }
  it('calling anything that is not a built-in is an error', () => {
    for (const e of ['xs.push(3)', 'o.toString()', 's.toUpperCase()', '(1)()', 'constructor("x")()', 'round.constructor("return 1")()']) {
      const r = evalOnly(e, STATE); expect(r.diags.length).toBeGreaterThan(0);
    }
  });
});

describe('interpreter: writes only reach @state and never the prototype chain', () => {
  it('blocks prototype-polluting assignment paths in every syntax', () => {
    for (const a of ['o.__proto__.polluted = 1', 'o["__proto__"]["polluted"] = 1', 'o.constructor.prototype.polluted = 1', 'o["constructor"] = 1', 'xs.__proto__ = 1', 'xs["__proto__"].polluted = 1', 'o.prototype = 1']) {
      const r = run('0', '@state xs = [1]\n@state o = { a: 1 }', a);
      expect(({} as any).polluted).toBeUndefined(); expect((Object.prototype as any).polluted).toBeUndefined(); expect(([] as any).polluted).toBeUndefined();
      expect(r.diags.length).toBeGreaterThan(0);
    }
  });
  it('cannot assign to built-ins, loop variables, computed values, or undeclared names', () => {
    for (const a of ['round = 1', 'list = 1', 'idle = 1', 'emit = 1', 'zzz = 1', 'c = 1', 'x = 1']) {
      const r = run('0', '@state a = 1\n@computed c = a + 1', a);
      expect(r.diags.length).toBeGreaterThan(0);
    }
  });
  it('object literals and list helpers refuse dangerous keys', () => {
    expect(run('{ __proto__: 1 }').diags.length).toBeGreaterThan(0);
    expect(run('{ constructor: 1 }').diags.length).toBeGreaterThan(0);
    expect(run('list.update([{id:1}], "id", 1, { __proto__: { p: 1 } })').diags.length).toBeGreaterThan(0);
    expect(run('list.groupBy([{k:"__proto__"}], "k")').v).toEqual({});
    expect(({} as any).k).toBeUndefined();
  });
  it('state returned by helpers has no inherited surprises (null-prototype groups)', () => {
    const r = run('list.countBy([{k:"toString"},{k:"a"}], "k")');
    expect(r.v).toEqual({ toString: 1, a: 1 });
    expect(typeof (r.v as any).hasOwnProperty).toBe('undefined');
  });
});

describe('interpreter: action/binding parameters cannot be used to escape', () => {
  it('a binding parameter cannot be rebound to a built-in, prototype or another document variable by name', () => {
    const c = compile('@component C(v: binding) {\n  @button("x", click=v = 1)\n}\n@state ok = 0\n@C(constructor)\n@C(round)\n@C(__proto__.x)', reg);
    const rt = createRuntime(c.document, reg);
    const btns: any[] = []; (function f(ns: any[]) { ns.forEach((n) => { if (n.name === 'button') btns.push(n); f(n.children ?? []); }); })(rt.render().nodes);
    btns.forEach((b) => b.props.click?.());
    expect(({} as any).x).toBeUndefined(); expect(rt.snapshot().state.ok).toBe(0);
    expect(c.diagnostics.filter((d) => d.severity === 'error').length).toBeGreaterThan(0);
  });
});
