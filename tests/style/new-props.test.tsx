// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createHost } from '@nextmd/host';

const host = () => createHost({ security: { profile: 'trusted' } } as never);
const codes = (src: string) => { const i = host().create({ source: src }); return [...i.diagnostics, ...i.runtime.render().diagnostics].map((d) => d.code + ':' + d.message); };
const self = (src: string) => (host().create({ source: src }).inspectStyle('x').style as { self?: Record<string, string>; box?: Record<string, string> });

describe('§9 properties: every valid value has an effect, every invalid one a diagnostic (never silently ignored)', () => {
  it('valid values compile to the documented declarations', () => {
    expect(self('@box(id=x, rounded=[8, 0, "full", 4]) {\n  a\n}').self?.borderRadius).toBe('8px 0px 9999px 4px');
    expect(self('@box(id=x, tt=uppercase, clamp=3) {\n  a\n}').self).toMatchObject({ textTransform: 'uppercase', WebkitLineClamp: '3' });
    expect(self('@box(id=x, fblur=4, backdrop=8) {\n  a\n}').self).toMatchObject({ filter: 'blur(4px)', backdropFilter: 'blur(8px)' });
    expect(self('@box(id=x, mx=auto, pos=absolute, top=10, left="50%") {\n  a\n}').box).toMatchObject({ marginLeft: 'auto', marginRight: 'auto', position: 'absolute', top: '10px', left: '50%' });
  });
  it('costly effects are bounded: out-of-range values are clamped, not passed through', () => {
    expect(self('@box(id=x, fblur=9999) {\n  a\n}').self?.filter).toBe('blur(24px)');
    expect(self('@box(id=x, backdrop=9999) {\n  a\n}').self?.backdropFilter).toBe('blur(16px)');
    expect(self('@box(id=x, clamp=999) {\n  a\n}').self?.WebkitLineClamp).toBe('12');
    expect(self('@box(id=x, top=99999999) {\n  a\n}').box?.top).toBe('4000px');
  });
  it('invalid values and forbidden forms are reported', () => {
    expect(codes('@box(rounded=[1, 2]) {\n  a\n}').join()).toMatch(/radius|corner/i);
    expect(codes('@box(pos=fixed) {\n  a\n}').join()).toMatch(/relative|absolute|sticky|one of/i);
    expect(codes('@box(tt=shout) {\n  a\n}').join()).toMatch(/one of/i);
    expect(codes('@box(fblur="url(x)") {\n  a\n}').join()).toMatch(/px|number/i);
  });
  it('no way to reach CSS injection through the new properties', () => {
    for (const bad of ['red;}body{display:none', 'url(https://evil.test/x)', '</style><script>']) {
      const i = host().create({ source: `@box(id=x, top=${JSON.stringify(bad)}, tt=${JSON.stringify(bad)}, mx=${JSON.stringify(bad)}) {\n  a\n}` });
      const st = i.inspectStyle('x').style as { self?: object; box?: object };
      expect(JSON.stringify(st)).not.toMatch(/evil|display:none|script/);
    }
  });
});
