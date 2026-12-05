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
  it('2.7.3: every built-in message has a pt-BR translation, and no pt-BR value equals the English one except identical words', () => {
    const en = Object.keys(DEFAULT_MESSAGES), pt = Object.keys(resolveMessages('pt-BR'));
    expect(pt.sort()).toEqual(en.sort());
    const same = en.filter((k) => resolveMessages('pt-BR')[k as keyof typeof DEFAULT_MESSAGES] === DEFAULT_MESSAGES[k as keyof typeof DEFAULT_MESSAGES]);
    expect(same).toEqual(['slide']);                                  // the only word that is spelled the same in both languages
  });
  it('2.7.3: control labels (counter, rating, slider handles, pagination, select, chart empty state) follow the locale', () => {
    const src = '@state n = 1\n@state r = [1, 5]\n@state s = null\n@counter("c", bind=n)\n@rating("r", bind=n)\n@rangeslider("p", bind=r, min=0, max=9)\n@select("s", bind=s, options=["a"])\n@pagination(total=50, pageSize=10)\n@chart.bar("x")';
    const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never);
    const html = render(createElement(NextMDView, { runtime: inst.runtime, locale: 'pt-BR' } as never)).container.innerHTML;
    for (const w of ['Diminuir', 'Aumentar', 'Mínimo', 'Máximo', 'Paginação', 'Sem dados', '1 de 5']) expect(html, w).toContain(w);
    const en = render(createElement(NextMDView, { runtime: inst.runtime, locale: 'en' } as never)).container.innerHTML;
    for (const w of ['Decrease', 'Increase', 'Minimum', 'Maximum', 'Pagination', 'No data', '1 of 5']) expect(en, w).toContain(w);
  });
  it('2.7.3: a document cannot change host messages (there is no document-level channel; props and state cannot reach them)', () => {
    const src = '@state open = "pwned"\n@modal("Aviso", open="pwned", messages={ open: "pwned" }) {\n  Olá\n}';
    const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never);
    const html = render(createElement(NextMDView, { runtime: inst.runtime } as never)).container.innerHTML;
    expect(html).not.toContain('pwned'); expect(html).toContain('Open');                // the trigger text comes from the host catalogue only
  });
});
