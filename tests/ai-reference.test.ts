import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { createHost } from '@nextmd/host';
import { createDefaultRegistry } from '@nextmd/components';
import { countTokens } from '@nextmd/tokens';

// Phase 2.7.4: the layered AI references are validated against the real compiler/runtime, so documentation cannot promise what the language does not do.
const dir = 'docs/ai/v2';
const files = ['core.txt', 'complete.txt', ...readdirSync(`${dir}/modules`).map((f) => `modules/${f}`)];
const blocks = (t: string) => [...t.matchAll(/```mdx2\n([\s\S]*?)```/g)].map((m) => m[1]!);
const diag = (s: string) => { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: s } as never); i.runtime.setSurface({ width: 900 }); return [...i.diagnostics, ...i.runtime.render().diagnostics].filter((d: any) => d.severity !== 'info'); };
const reg: any = createDefaultRegistry();
const known = new Set<string>([...reg.all().map((s: any) => s.name), 'state', 'computed', 'if', 'else', 'for', 'component', 'slot', 'fill', 'patch', 'use', 'module', 'render', 'main', 'set', 'data', 'insert', 'replace', 'move', 'remove', 'nextmd']);

describe('AI reference layers (docs/ai/v2)', () => {
  it('every ```mdx2 example compiles and renders with zero errors AND zero warnings', () => {
    let n = 0;
    for (const f of files.filter((x) => x !== 'complete.txt')) for (const b of blocks(readFileSync(`${dir}/${f}`, 'utf8'))) { n++; expect(diag(b).map((d: any) => `${f}: ${d.code}: ${d.message}`), b).toEqual([]); }
    expect(n).toBeGreaterThanOrEqual(10);
  });
  it('every @name written in the prose refers to a real component or language directive (no documented phantoms)', () => {
    const bad: string[] = [];
    for (const f of ['core.txt', ...readdirSync(`${dir}/modules`).map((x) => `modules/${x}`)]) {
      const prose = readFileSync(`${dir}/${f}`, 'utf8').replace(/```[\s\S]*?```/g, '');
      for (const m of prose.matchAll(/(?<![\w\\])@([A-Za-z][\w.]*)/g)) { const n = m[1]!.replace(/\.$/, ''); if (!known.has(n) && !/^[A-Z]/.test(n) && !['useTheme', 'scope', 'hover', 'focus', 'active', 'tooltip', 'variant', 'style', 'theme', 'permissions', 'events', 'emit', 'else'].includes(n)) bad.push(`${f}: @${n}`); }
    }
    expect([...new Set(bad)]).toEqual([]);
  });
  it('generated signatures only name properties the registry really declares', () => {
    const core = readFileSync(`${dir}/core.txt`, 'utf8');
    for (const [, name, args] of core.matchAll(/^- @([\w.]+)\((.*?)\)(?: ⏎.*?)? — /gm)) {
      const specs = reg.all().filter((s: any) => s.name === name); expect(specs.length, name).toBeGreaterThan(0);
      const props = new Set(specs.flatMap((s: any) => s.props.map((p: any) => p.name)));
      for (const m of args!.matchAll(/(?:^|, )([A-Za-z][\w]*)[=?*(]/g)) expect(props.has(m[1]), `${name}.${m[1]}`).toBe(true);
    }
  });
  it('core reference stays within the 4,000-token research target (o200k)', () => {
    const t = countTokens(readFileSync(`${dir}/core.txt`, 'utf8')); expect(t.o200k).toBeLessThanOrEqual(4000);
  });
});
