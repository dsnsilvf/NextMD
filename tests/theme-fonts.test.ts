import { describe, expect, it } from 'vitest';
import { themeVars } from '@nextmd/core';
// 2.7.3: a theme font that is not installed must degrade to the right generic family (serif/mono/sans), and cannot inject CSS.
describe('theme font fallbacks', () => {
  const f = (font: string) => (themeVars({ base: { font }, light: {}, dark: {} } as never, false) as Record<string, string>)['--nmd-font'];
  it('serif names fall back to serif', () => { expect(f('Georgia')).toContain('serif'); expect(f('Georgia')).not.toContain('ui-sans-serif'); });
  it('mono names fall back to monospace', () => { expect(f('JetBrains Mono')).toContain('monospace'); });
  it('anything else falls back to sans-serif', () => { expect(f('Inter')).toContain('ui-sans-serif'); expect(f('Source Sans 3')).toContain('ui-sans-serif'); });
  it('quotes, braces and semicolons are stripped', () => { expect(f('x"; } body { display:none')).not.toMatch(/[;{}]/); });
});
