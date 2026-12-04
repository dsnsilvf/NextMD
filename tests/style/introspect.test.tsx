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
    const inst = host.create({ source: '@theme(dark)\n  color.primary = #f00\n\n@card\n  hi', surface: host.createSurface({ type: 'panel' }) });
    const i = inst.inspect();
    expect(i.surface?.type).toBe('panel');
    expect(i.themes).toContain('dark');
  });
});
