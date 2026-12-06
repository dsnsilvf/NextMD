import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { compile } from '@nextmd/runtime';
import { createHost } from '@nextmd/host';

const reg = createDefaultRegistry();
const diag = (src: string) => compile(src, reg).diagnostics;
const props = (src: string, comp: string) => { const i: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); const find = (n: any): any => (n?.name === comp ? n : (n?.children ?? []).map(find).find(Boolean)); return find({ children: i.runtime.render().nodes })?.props; };
const B = ' {\n@badge("x")\n}';

describe('typed literals are read by the property schema (no global quote mandate)', () => {
  it.each([['grid', 'cols', '3'], ['box', 'gap', '4'], ['button', 'disabled', 'true']])('@%s %s: bare and quoted give the same value; quoting warns, never errors', (c, k, v) => {
    const arg = (x: string) => (c === 'button' ? `"x", ${k}=${x}` : `${k}=${x}`); const body = c === 'button' ? '' : B;
    const bare = `@${c}(${arg(v)})${body}\n`, q = `@${c}(${arg(`"${v}"`)})${body}\n`;
    expect(props(q, c)![k]).toEqual(props(bare, c)![k]);
    expect(diag(bare).filter((d) => d.severity !== 'info')).toEqual([]);
    const d = diag(q); expect(d.some((x) => x.severity === 'error')).toBe(false); expect(d.find((x) => x.code === 'quoted-scalar')?.severity).toBe('warning');
  });
  it('non-numeric / non-boolean strings are still errors', () => {
    expect(diag(`@grid(cols="three")${B}`).some((d) => d.code === 'type-mismatch' && d.severity === 'error')).toBe(true);
    expect(diag(`@button("x", disabled="yes")`).some((d) => d.code === 'type-mismatch' && d.severity === 'error')).toBe(true);
  });
  it('enums and palette words accept both bare and quoted forms', () => {
    expect(diag(`@box(justify=between)${B}`).filter((d) => d.severity !== 'info')).toEqual([]);
    expect(diag(`@box(justify="between")${B}`).filter((d) => d.severity !== 'info')).toEqual([]);
    expect(diag(`@box(bg=red)${B}`).filter((d) => d.severity !== 'info')).toEqual([]);
    expect(diag(`@box(bg="red")${B}`).filter((d) => d.severity !== 'info')).toEqual([]);
  });
  it('style properties already coerce quoted numbers and stay silent (w="300", pad="3")', () => {
    for (const a of ['w="300"', 'pad="3"']) expect(diag(`@box(${a})${B}`).filter((d) => d.severity !== 'info')).toEqual([]);
  });
});
