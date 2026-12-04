// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, act, mountDoc } from '../helpers/dom';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

/** Invariants that must hold for ANY document, whatever it contains. */
function assertSafeDom(root: HTMLElement, label = '') {
  const bad: string[] = [];
  root.querySelectorAll('*').forEach((el) => {
    const tag = el.tagName.toLowerCase();
    if (['script', 'iframe', 'object', 'embed', 'base', 'meta', 'link', 'frame', 'applet'].includes(tag)) bad.push(`<${tag}>`);
    // The ONLY <style> NextMD ever draws: generated @keyframes (typed numbers, keywords, palette colors) with the renderer's own marker.
    if (tag === 'style') {
      const css = el.textContent ?? '';
      const sheetOk = el.hasAttribute('data-nmd-styles') && css.split('\n').filter(Boolean).every((rule) => /^[^{}<;"'\\@]+\{([a-z]+(?:[A-Z]?[a-z-]*)*|[a-z-]+):[\w\s.,%#()/+*:-]{1,240}(;[a-z-]+:[\w\s.,%#()/+*:-]{1,240})*\}$/.test(rule)) && !/(url\(|@import|expression\(|javascript:|behavior:|-moz-binding|<)/i.test(css);
      const ok = sheetOk || el.hasAttribute('data-nmd-keyframes') && /^(@keyframes nmd-[\w-]+\{(\d+(\.\d+)?%\{[a-z-]+:[^;{}<>]*(;[a-z-]+:[^;{}<>]*)*\})+\})+$/.test(css) && !/(url\(|@import|expression\(|javascript:|behavior:|-moz-binding|<)/i.test(css);
      if (!ok) bad.push('<style>');
    }
    for (const a of Array.from(el.attributes)) {
      const n = a.name.toLowerCase(), v = a.value.trim().toLowerCase().replace(/[\s\u0000-\u001f]/g, '');
      if (n.startsWith('on')) bad.push(`${tag}[${n}]`);
      if (['href', 'src', 'action', 'formaction', 'xlink:href', 'srcdoc', 'data'].includes(n) && /^(javascript|vbscript|data:text|data:application|data:image\/svg)/.test(v)) bad.push(`${tag}[${n}=${a.value.slice(0, 30)}]`);
      if (n === 'style' && /(url\((?!#[\w-]+\))|expression\(|javascript:|@import|behavior:|-moz-binding)/i.test(a.value)) bad.push(`${tag}[style=${a.value.slice(0, 40)}]`);
      if (n === 'href' && /^https?:/i.test(a.value) && el.getAttribute('target') === '_blank' && !/noopener/.test(el.getAttribute('rel') ?? '')) bad.push('target=_blank without noopener');
    }
    if (tag === 'img' && /^https?:\/\//i.test(el.getAttribute('src') ?? '') && el.getAttribute('referrerpolicy') !== 'no-referrer') bad.push('img without no-referrer');
  });
  expect(bad, label).toEqual([]);
}

const HOSTILE: Record<string, string> = {
  'markdown html': '<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n\n<iframe src="javascript:alert(1)"></iframe>\n\n[x](javascript:alert(1))\n\n[y](  JaVaScRiPt:alert(1))\n\n[z](java\nscript:alert(1))\n\n![i](javascript:alert(1))\n\n![d](data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+)',
  'link entities': '[a](&#106;avascript:alert(1))\n\n[b](&#x6A;avascript&colon;alert(1))\n\n<a href="javascript:alert(1)">c</a>\n\n<svg onload=alert(1)>',
  'color / style injection': '@badge("x", color="red; background:url(https://evil/x)")\n@badge("y", color="red\\"onmouseover=\\"alert(1)")\n@progress(value=50, color="expression(alert(1))")\n@card(bg="url(javascript:alert(1))", radius="1px; x:y")\n@text("z", deco=1)',
  'attribute injection via text': '@card(title="\\"><img src=x onerror=alert(1)>") {\n  @button("\\"><script>alert(1)</script>", click=x = 1)\n}\n@state x = 0\n@input("<b onclick=1>", bind=x)\n@avatar(name="<img onerror=1>", src="javascript:alert(1)")',
  'urls in components': '@image("javascript:alert(1)", alt="a")\n@image("data:text/html;base64,PHNjcmlwdD4=", alt="b")\n@gallery(images=["javascript:alert(1)", "//evil.example/x.png", "https://evil.example/y.png"])\n@video("javascript:alert(1)")\n@avatar(name="x", src="https://evil.example/a.png")',
  'canvas / svg': '@canvas(300, 200) {\n  @rect(0, 0, 10, 10, fill="url(#x)")\n  @text("<script>alert(1)</script>", 10, 10)\n  @icon("user\\"onload=\\"alert(1)", 5, 5)\n  @rect(0, 0, 10, 10, fill="javascript:alert(1)")\n  @path("M0 0 L10 10\\"onload=alert(1)")\n}',
  'chart labels': '@bar(data=[1, 2], labels=["<img src=x onerror=alert(1)>", "</text><script>alert(1)</script>"])\n@donut(data=[1, 2], labels=["a", "<svg onload=1>"])',
};

describe('rendering invariants (hostile documents)', () => {
  for (const [name, src] of Object.entries(HOSTILE)) {
    it(`no executable output: ${name}`, () => {
      const m = mountDoc(src);
      assertSafeDom(m.container, name);
      // external hosts are blocked by default: no request-capable element points at a foreign origin
      m.container.querySelectorAll('img[src], video[src], audio[src]').forEach((e) => expect(e.getAttribute('src')).not.toMatch(/evil\.example/));
    });
  }
  it('every official example renders within the invariants', () => {
    const dir = join(process.cwd(), 'examples');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.mdx2'))) { const m = mountDoc(readFileSync(join(dir, f), 'utf8')); assertSafeDom(m.container, f); m.unmount(); }
  });
  it('a numeric prop cannot create a layout bomb', () => {
    const m = mountDoc('@grid(cols=999999, gap=99999) {\n  a\n}\n@spacer(1e9)\n@skeleton(lines=1e6)\n@container(maxWidth=1e12) {\n  x\n}');
    const html = m.container.innerHTML;
    expect(html).not.toMatch(/999999|1e9|1000000000|1e\+/);
    expect(m.container.querySelectorAll('[aria-busy] > div').length).toBeLessThanOrEqual(20);
    expect(m.inst.runtime.render().diagnostics.some((d) => d.code === 'value-clamped')).toBe(true);
  });
});

describe('overlays cannot take over the host', () => {
  const MODAL = '@state open = true\n@modal(bind=open, title="Aviso") {\n  Compre agora!\n}';
  it('a modal that the document opens by itself stays inside its message and does not take focus', () => {
    const host = document.createElement('input'); document.body.appendChild(host); host.focus();
    const m = mountDoc(MODAL, {}, { overlays: 'viewport' });
    const b = m.container.querySelector('[data-nmd-backdrop]')!;
    expect(b.getAttribute('data-nmd-backdrop')).toBe('contained');
    expect(b.className).toContain('absolute'); expect(b.className).not.toContain('fixed');
    expect(document.activeElement).toBe(host);
    host.remove();
  });
  it('by default even a user-opened modal is contained; `viewport` is opt-in and only for user gestures', async () => {
    const SRC = '@modal(title="T", trigger="Abrir") {\n  corpo\n}';
    const u = userEvent.setup();
    const a = mountDoc(SRC);
    await act(async () => { await u.click(a.getByText('Abrir')); });
    expect(a.container.querySelector('[data-nmd-backdrop]')!.getAttribute('data-nmd-backdrop')).toBe('contained');
    expect(document.activeElement?.getAttribute('role')).toBe('dialog');          // user-initiated: focus moves into the dialog
    cleanup();
    const b = mountDoc(SRC, {}, { overlays: 'viewport' });
    await act(async () => { await u.click(b.getByText('Abrir')); });
    expect(b.container.querySelector('[data-nmd-backdrop]')!.getAttribute('data-nmd-backdrop')).toBe('viewport');
  });
  it('overlays register no listeners on the host document (Escape is handled inside the dialog)', async () => {
    const spy = vi.spyOn(document, 'addEventListener');
    const u = userEvent.setup();
    const m = mountDoc('@modal(title="T", trigger="Abrir") {\n  corpo\n}\n@popover(trigger="Mais") {\n  x\n}');
    await act(async () => { await u.click(m.getByText('Abrir')); });
    await act(async () => { await u.keyboard('{Escape}'); });
    expect(m.container.querySelector('[role=dialog]')).toBeNull();
    await act(async () => { await u.click(m.getByText('Mais')); });
    expect(spy.mock.calls.filter(([t]) => t === 'keydown')).toEqual([]);
  });
});

describe('drawing and lifecycle budgets', () => {
  it('canvas size is clamped and only a bounded number of shapes animate', () => {
    const m = mountDoc('@canvas(1e9, 1e9) {\n  @for i in 400 {\n    @circle(i, 5, 3, animate="pulse")\n  }\n}');
    const svg = m.container.querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toBe('0 0 10000 10000');
    const n = m.container.querySelectorAll('[class*="nmd-anim"]').length;
    expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(100);
  });
  it('a suspended document pauses its media and animations; resume restores them', async () => {
    const m = mountDoc('@canvas(100, 100) {\n  @circle(5, 5, 3, animate="pulse")\n}');
    const root = m.container.querySelector('.nmd-root')!;
    expect(root.hasAttribute('data-nmd-suspended')).toBe(false);
    act(() => { m.inst.suspend(); });
    expect(root.hasAttribute('data-nmd-suspended')).toBe(true);
    act(() => { m.inst.resume(); });
    expect(root.hasAttribute('data-nmd-suspended')).toBe(false);
  });
});
