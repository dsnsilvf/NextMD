import { describe, expect, it } from 'vitest';
import { createHost } from '@nextmd/host';

describe('introspection (Studio SDK metadata)', () => {
  const host = createHost();
  it('exposes component schemas with props, states, events, animatable props', () => {
    const star = host.schemas('Drawing').find((s) => s.name === 'star')!;
    expect(star.props.find((p) => p.name === 'points')?.type).toBe('number');
    expect(star.animatableProps).toContain('r');
    const button = host.schemas().find((s) => s.name === 'button')!;
    expect(button.states).toContain('hover');
    expect(button.events.length).toBeGreaterThan(0);
    expect(JSON.parse(JSON.stringify(button)).name).toBe('button');
  });
  it('inspects an instance: surface, styling policy and document themes', () => {
    const inst = host.create({ source: '@theme(dark) {\n  color.primary = #f00\n}\n\n@card {\n  hi\n}', surface: host.createSurface({ type: 'panel' }) });
    const i = inst.inspect();
    expect(i.surface?.type).toBe('panel');
    expect(i.themes).toContain('dark');
  });
});

describe('inspectStyle (per node)', () => {
  const h = createHost({ legacyUnrestricted: true });
  const src = '@theme {\n  primary: "#112233"\n}\n@style(alerta) {\n  bg: "#ff0000"\n  rounded: 4\n}\n@variant(button.neon) {\n  fg: "#00ff00"\n}\n@card(id=c1, style=alerta, pad=8) {\n  x\n}\n@button("Go", id=b1, variant="neon", bg="#0000ff", bogus=1)';
  it('returns effective style and the origin layer of each declaration', () => {
    const i = h.create({ source: src }).inspectStyle('c1');
    expect(i.found).toBe(true); expect(i.component).toBe('card'); expect(i.namedStyle).toMatch(/named style/);
    const decls = { ...i.style.box, ...i.style.self };
    expect(JSON.stringify(decls)).toContain('#ff0000');
    expect(Object.values(i.origins).join('|')).toMatch(/named style/i);
  });
  it('shows which layer won when several define the same property (component property beats variant)', () => {
    const i = h.create({ source: src }).inspectStyle('b1');
    expect(JSON.stringify({ ...i.style.box, ...i.style.self })).toContain('#0000ff');
    expect(i.variant).toMatch(/^variant/); expect(i.props.accepted).toContain('bg');
    expect(Object.values(i.origins).some((o) => /component propert/i.test(o))).toBe(true);
  });
  it('unknown node → found:false; author view carries no host policy, privileged view does', () => {
    const inst = h.create({ source: src });
    expect(inst.inspectStyle('nope').found).toBe(false);
    expect(Object.keys(inst.inspectStyle('c1'))).not.toContain('security');
    const p = inst.inspectPrivileged('c1'); expect(p.security.profile).toBeDefined(); expect(p.style?.found).toBe(true);
  });
});
