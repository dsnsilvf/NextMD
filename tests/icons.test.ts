import { describe, expect, it } from 'vitest';
import { ICONS } from '@nextmd/canvas';
import { ICON_NAMES } from '@nextmd/core';
import { createHost } from '@nextmd/host';
const codes = (src: string) => { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); return [...i.diagnostics, ...i.runtime.render().diagnostics].map((d) => d.code); };
describe('icons', () => {
  it('the core name list equals the canvas icon set', () => { expect([...ICON_NAMES].sort()).toEqual(Object.keys(ICONS).sort()); });
  it('an unknown icon name is diagnosed (glyph and icon=), a known one is not', () => {
    expect(codes('@glyph("nope-xyz")')).toContain('unknown-icon'); expect(codes('@button("x", icon="nope")')).toContain('unknown-icon');
    expect(codes('@glyph("save")')).not.toContain('unknown-icon'); expect(codes('@button("x", icon="save")')).not.toContain('unknown-icon');
  });
});
