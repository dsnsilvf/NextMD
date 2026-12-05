import { describe, expect, it } from 'vitest';
import { createHost } from '@nextmd/host';
const render = (source: string) => { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); return inst.runtime.render(); };
describe('percentage literals (2.7.2)', () => {
  it('`maxw=70%` is a percentage, not 70px (was silently 70px in 2.7.1); `7 % 3` is still modulo', () => {
    const css = (src: string) => JSON.stringify(render(src).nodes);
    expect(css('@box(maxw=70%)')).toContain('70%'); expect(css('@box(maxw=70%)')).not.toContain('70px');
    expect(css('@box(w=50%, h=40%)')).toContain('50%');
    const t = render('@state r = 7 % 3\n@text(r)'); expect(t.diagnostics.filter((d) => d.severity === 'error')).toEqual([]); expect(JSON.stringify(t.nodes)).toMatch(/"text":"?1"?/);
  });
  it('keyframe offsets keep accepting `50%`', () => {
    const r = render('@animation(pulse, duration=1) {\n  @keyframe(offset=0%, opacity=1)\n  @keyframe(offset=50%, opacity=.4)\n}\n@box(animate=pulse)');
    expect(r.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
  });
});
