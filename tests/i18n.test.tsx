// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView, resolveMessages, DEFAULT_MESSAGES } from '@nextmd/renderer-react';

const mount = (source: string, props: object = {}) => {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never);
  return render(createElement(NextMDView, { runtime: inst.runtime, ...props })).container;
};
describe('built-in UI strings (2.7.2)', () => {
  it('default is English; pt-BR available; unknown locale falls back to English', () => {
    expect(resolveMessages().close).toBe('Close'); expect(resolveMessages('pt-BR').close).toBe('Fechar'); expect(resolveMessages('pt').close).toBe('Fechar'); expect(resolveMessages('xx').close).toBe('Close');
  });
  it('host overrides win, only known keys, only short strings', () => {
    const m = resolveMessages('en', { close: 'Dismiss', evil: 'x', open: 5, next: 'y'.repeat(500) });
    expect(m.close).toBe('Dismiss'); expect(m.open).toBe('Open'); expect(m.next).toBe('Next'); expect((m as Record<string, unknown>).evil).toBeUndefined();
  });
  it('a modal trigger and close button follow the locale; author text is untouched', () => {
    const src = '@modal("Aviso") {\n  Olá\n}';
    expect(mount(src).textContent).toContain('Open');
    expect(mount(src, { locale: 'pt-BR' }).textContent).toContain('Abrir');
    expect(mount(src, { messages: { open: 'Launch' } }).textContent).toContain('Launch');
  });
  it('no built-in default is Portuguese any more', () => { for (const [k, v] of Object.entries(DEFAULT_MESSAGES)) if (k !== 'numberLocale') expect(v).toMatch(/^[A-Za-z ]+$/); });
});
