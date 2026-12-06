import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createDefaultRegistry } from '@nextmd/components';
import { STYLE_PROP_LIST, UNIVERSAL_PROPS, propIndex, isStyleProp } from '@nextmd/core';
import { compile } from '@nextmd/runtime';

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

describe('KNOWN DEFECT (flip when Milestone B aligns the layers): long style aliases are accepted by isStyleProp() but rejected by the validator', () => {
  const aliases = STYLE_PROP_LIST.flatMap((d) => (d.aliases ?? []).map((a) => [a, d.name] as const));
  it('is exactly the 9 aliases documented in docs/phase-2.7.5/component-audit.md', () => {
    expect(aliases.map(([a]) => a).sort()).toEqual(['alignSelf', 'background', 'family', 'margin', 'padding', 'radius', 'textAlign', 'textColor', 'textSize']);
    for (const [a] of aliases) expect(isStyleProp(a)).toBe(true);
    for (const [a] of aliases) expect(compile(`@box(${a}=2) {\n@badge("x")\n}`, reg).diagnostics.some((d) => d.code === 'unknown-prop' && d.message.includes(`"${a}"`)), a).toBe(true);
  });
});
