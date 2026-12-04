// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createHost } from '@nextmd/host';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { NextMDView } from '@nextmd/renderer-react';

const mount = (source: string) => {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source });
  const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { container, inst };
};
const inputType = (c: HTMLElement) => (c.querySelector('input') as HTMLInputElement).type;

describe('literal vs reference (ADR-2.7-02): the existence of a variable never changes the meaning of a literal', () => {
  it('regression (found by the independent AI experiment): `type=email` is the enum value even when @state email exists', () => {
    expect(inputType(mount('@state email = ""\n@input("Email", bind=email, type=email)').container)).toBe('email');
  });
  it('negative control: the same document without the colliding state gives the same result', () => {
    expect(inputType(mount('@state mail = ""\n@input("Email", bind=mail, type=email)').container)).toBe('email');
  });
  it('positive control: an identifier that is NOT a declared value is still read as a reference', () => {
    expect(inputType(mount('@state kind = "password"\n@state v = ""\n@input("P", bind=v, type=kind)').container)).toBe('password');
  });
  it('an undeclared word that is not state keeps the documented fallback (default type) with a diagnostic', () => {
    const m = mount('@state v = ""\n@input("P", bind=v, type=hologram)');
    expect(inputType(m.container)).toBe('text');
    expect(m.inst.diagnostics.concat(m.inst.runtime.render().diagnostics).some((d) => d.code === 'bad-prop')).toBe(true);
  });
});
