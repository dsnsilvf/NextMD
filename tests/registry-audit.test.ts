import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createDefaultRegistry } from '@nextmd/components';
import { STYLE_PROP_LIST, UNIVERSAL_PROPS, propIndex, isStyleProp, findProp } from '@nextmd/core';
import { compile } from '@nextmd/runtime';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

const reg = createDefaultRegistry();
const inv = JSON.parse(readFileSync(new URL('../docs/phase-2.7.5/data/component-inventory.json', import.meta.url), 'utf8'));

describe('registry inventory (Phase 2.7.5 audit data is in sync with the live registry)', () => {
  it('counts match', () => {
    expect(reg.all().length).toBe(154); expect(reg.names().length).toBe(153); expect(reg.categories().length).toBe(18); expect(UNIVERSAL_PROPS.length).toBe(82);
    expect(inv.components.length).toBe(reg.all().length);
    expect(inv.summary.ownPropertyDeclarations).toBe(reg.all().reduce((n, s) => n + propIndex(s).own.length, 0));
    expect(inv.summary.distinctOwnPropertyNames).toBe(new Set(reg.all().flatMap((s) => propIndex(s).own.map((p) => p.name))).size);
  });
  it('every enum default is one of its values and every component has documentation', () => {
    for (const s of reg.all()) { expect(s.doc?.trim(), s.name).toBeTruthy(); for (const p of s.props) if (p.type === 'enum' && p.default !== undefined) expect(p.values, `${s.name}.${p.name}`).toContain(String(p.default)); }
  });
});

describe('style aliases name the same property as the canonical short form in every layer (fixed in 2.7.5 B)', () => {
  const aliases = STYLE_PROP_LIST.flatMap((d) => (d.aliases ?? []).map((a) => [a, d.name] as const));
  const sample: Record<string, string> = { margin: '2', padding: '3', radius: '"lg"', textAlign: '"center"', textColor: '"#e11"', textSize: '20', alignSelf: '"center"', background: '"#0a0"', family: '"serif"' };
  const html = (src: string) => {
    const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); inst.runtime.setSurface({ width: 800 });
    return renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime }));
  };
  it('are exactly the 9 aliases of the audit', () => {
    expect(aliases.map(([a]) => a).sort()).toEqual(['alignSelf', 'background', 'family', 'margin', 'padding', 'radius', 'textAlign', 'textColor', 'textSize']);
  });
  it.each(aliases)('%s = %s: accepted by the validator and rendered identically', (a, canon) => {
    expect(isStyleProp(a)).toBe(true);
    const mk = (n: string) => `@box(${n}=${sample[a]}) {\n@badge("x")\n}`;
    const d = compile(mk(a), reg).diagnostics;
    expect(d.filter((x) => x.severity === 'error' || x.code === 'unknown-prop'), a).toEqual([]);
    expect(html(mk(a))).toBe(html(mk(canon)));
    expect(html(mk(a))).not.toBe(html('@box() {\n@badge("x")\n}'));
  });
  it('writing a property and its alias together is reported as a duplicate', () => {
    const d = compile('@box(bg="#e11", background="#0a0") {\n@badge("x")\n}', reg).diagnostics;
    expect(d.some((x) => x.code === 'duplicate-prop')).toBe(true);
  });
  it('a component own property of the alias name still wins over the style alias', () => {
    for (const s of reg.all()) for (const [a] of aliases) { const own = propIndex(s).own.find((p) => p.name === a); if (own) expect(findProp(s, a)).toBe(own); }
  });
});
