import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createDefaultRegistry } from '@nextmd/components';
import { compile } from '@nextmd/runtime';

const reg = createDefaultRegistry();
const diags = (src: string) => compile(src, reg).diagnostics;
const codes = (src: string) => diags(src).map((d) => d.code);

describe('static expression types (only certain findings are reported)', () => {
  it('arithmetic on values that are certainly not numbers', () => {
    expect(codes('@state l = [1]\n{{ l - 1 }}')).toContain('operator-type');
    expect(codes('{{ "abc" * 2 }}')).toContain('operator-type');
    expect(codes('{{ -[1] }}')).toContain('operator-type');
    expect(codes('{{ [1] < 2 }}')).toContain('operator-type');
  });
  it('function arguments and return types propagate', () => {
    expect(codes('@state n = 3\n{{ sum(n) }}')).toContain('argument-type');
    expect(codes('@state n = 3\n{{ upper(n) }}')).not.toContain('argument-type');
    expect(codes('@state xs = [1,2]\n{{ round(xs) }}')).toContain('argument-type');
    expect(codes('@state n = 3\n@progress(value=format.currency(n))')).toContain('type-mismatch');   // string passed to a number prop
    expect(codes('@state n = 3\n@progress(value=n * 10)')).not.toContain('type-mismatch');
    expect(codes('@state xs = [1]\n@progress(value=len(xs))')).not.toContain('type-mismatch');
    expect(codes('{{ list.sum(3) }}')).toContain('argument-type');
  });
  it('member/index misuse and state type drift in handlers', () => {
    expect(codes('@state n = 3\n{{ n.foo }}')).toContain('member-of-primitive');
    expect(codes('@state xs = [1]\n{{ xs["a"] }}')).toContain('index-type');
    expect(codes('@state n = 0\n@button("x", click=n = "oops")')).toContain('state-type-drift');
    expect(codes('@state n = 0\n@button("x", click=n = n + 1)')).not.toContain('state-type-drift');
    expect(codes('@state n = 0\n@button("x", click=n += "a")')).toContain('operator-type');
  });
  it('unknown types never produce findings (loop variables, parameters, untyped data, null initial values)', () => {
    expect(codes('@state rows = [{ a: 1 }]\n@for r in rows {\n  {{ r.a * 2 }} {{ r.name - 1 }}\n}')).toEqual([]);
    expect(codes('@state sel = null\n{{ sel - 1 }}')).toEqual([]);
    expect(codes('@component C(x) {\n  {{ x * 2 }}\n}\n@C(3)')).toEqual([]);
    expect(codes('{{ "5" * 2 }}')).toEqual([]);                           // numeric strings are accepted at runtime
  });
  it('official examples produce no type findings (no false positives)', () => {
    const dir = join(process.cwd(), 'examples');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.mdx2') && !['errors.mdx2', 'strict-tolerant.mdx2'].includes(x))) {   // these demonstrate diagnostics on purpose
      const bad = diags(readFileSync(join(dir, f), 'utf8')).filter((d) => ['operator-type', 'argument-type', 'type-mismatch', 'member-of-primitive', 'index-type', 'state-type-drift'].includes(d.code));
      expect(bad.map((d) => `${f}:${d.span.start.line} ${d.message}`)).toEqual([]);
    }
  });
});
