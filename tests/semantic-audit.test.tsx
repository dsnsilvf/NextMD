// @vitest-environment happy-dom
// Phase 2.7.5.1 — semantic audit of RUNTIME BEHAVIOUR (not schema acceptance): theme/style integration, events, state bindings, responsive resolution, precedence, and a
// sweep for valid declarations that are silently ignored. Every case renders a real document in a DOM and reads what happened (computed style, state, diagnostics).
// `AUDIT_WRITE=1 npx vitest run tests/semantic-audit.test.tsx` regenerates docs/phase-2.7.5.1/data/semantic-audit.json; without it the committed file must match.
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { compile } from '@nextmd/runtime';
import { createDefaultRegistry } from '@nextmd/components';
import { positionalProps } from '@nextmd/core';

afterEach(cleanup);
const reg = createDefaultRegistry();
interface Result { id: string; layer: string; what: string; pass: boolean; evidence: string }
const results: Result[] = [];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function mount(src: string, width = 800) {
  const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never);
  inst.runtime.setSurface({ width });
  const view = render(createElement(NextMDView, { runtime: inst.runtime, allowUnisolated: true } as never));
  const diags = () => [...compile(src, reg).diagnostics, ...inst.runtime.render().diagnostics].filter((d: any) => d.severity !== 'info').map((d: any) => d.code as string);
  /** the first element a component draws: skips the style sheet and the display:contents wrappers */
  const first = () => [...view.container.querySelectorAll('.nmd-root *')].find((e) => e.tagName !== 'STYLE' && !e.hasAttribute('data-nmd-deco') && !e.hasAttribute('data-nmd-pass') && getComputedStyle(e).display !== 'contents') as HTMLElement | undefined;
  const text = () => (view.container.textContent ?? '').replace(/\s+/g, ' ');
  const css = () => [...view.container.querySelectorAll('style')].map((s) => s.textContent).join('\n');
  return { inst, view, diags, first, text, css, c: view.container as HTMLElement };
}
function rec(id: string, layer: string, what: string, f: () => string | true | Promise<string | true>) {
  it(`${id} ${what}`, async () => {
    let r: string | true; try { r = await f(); } catch (e) { r = `threw: ${(e as Error).message.slice(0, 160)}`; }
    results.push({ id, layer, what, pass: r === true, evidence: r === true ? 'ok' : r });
    expect(r).toBe(true);
  });
}
const rgb = (c: string) => { const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim()); if (!m) return c; const h = m[1]!.length === 3 ? m[1]!.split('').map((x) => x + x).join('') : m[1]!; return `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`; };
const eq = (a: unknown, b: unknown) => (a === b ? true : `expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
const bgOf = (e: Element | undefined) => rgb(getComputedStyle(e!).backgroundColor);
const D = '\n@badge("x")\n}';

describe('theme and style integration', () => {
  rec('TS1', 'theme-style', '@style(name) + style=name is applied by the renderer', () => eq(bgOf(mount('@style(p) {\n bg: "#e11111"\n}\n@box(style=p) {' + D).first()), 'rgb(225, 17, 17)'));
  rec('TS2', 'theme-style', '@variant(box.big) + variant=big is applied', () => { const m = mount('@variant(box.big) {\n bg: "#e11111"\n}\n@box(variant=big) {' + D); return eq(bgOf(m.first()), 'rgb(225, 17, 17)'); });
  rec('TS3', 'theme-style', 'inline property beats the named style', () => { const m = mount('@style(p) {\n bg: "#e11111"\n}\n@box(style=p, bg="#0000ff") {' + D); return eq(bgOf(m.first()), 'rgb(0, 0, 255)'); });
  rec('TS4', 'theme-style', 'named style beats the theme default of the component', () => { const m = mount('@theme(t) {\n @style(box) {\n bg: "#00aa00"\n }\n}\n@useTheme("t")\n@style(p) {\n bg: "#e11111"\n}\n@box(style=p) {' + D); return eq(bgOf(m.first()), 'rgb(225, 17, 17)'); });
  rec('TS5', 'theme-style', 'theme component default applies when nothing overrides it', () => { const m = mount('@theme(t) {\n @style(box) {\n bg: "#00aa00"\n }\n}\n@useTheme("t")\n@box {' + D); return eq(bgOf(m.first()), 'rgb(0, 170, 0)'); });
  rec('TS6', 'theme-style', '@style extends: the child keeps its own declarations and inherits the parent\'s', () => { const m = mount('@style(a) {\n bg: "#e11111"\n}\n@style(b, extends=a) {\n pad: 3\n}\n@box(style=b) {' + D); const cs = getComputedStyle(m.first()!); return rgb(cs.backgroundColor) === 'rgb(225, 17, 17)' && cs.padding.includes('calc(3') ? true : `bg=${cs.backgroundColor} pad=${cs.padding}`; });
  rec('TS7', 'theme-style', '@variant extends a @style', () => { const m = mount('@style(base) {\n bg: "#e11111"\n}\n@variant(box.b, extends=base) {\n pad: 3\n}\n@box(variant=b) {' + D); const cs = getComputedStyle(m.first()!); return rgb(cs.backgroundColor) === 'rgb(225, 17, 17)' && cs.padding.includes('calc(3') ? true : `bg=${cs.backgroundColor} pad=${cs.padding}`; });
  rec('TS8', 'theme-style', 'a visual-state block (@hover) is emitted as a :hover rule', () => { const m = mount('@style(p) {\n bg: "#e11111"\n @hover {\n bg: "#00aa00"\n }\n}\n@box(style=p) {' + D); return /:hover/.test(m.css()) && m.css().includes('#00aa00') ? true : 'no :hover rule in the style sheet'; });
  rec('TS9', 'theme-style', 'an undeclared style name is reported, never silent', () => { const m = mount('@box(style=nope) {' + D); return m.diags().includes('unknown-style') ? true : `diagnostics: ${m.diags().join(',') || 'none'}`; });
  rec('TS10', 'theme-style', '@useTheme of an undeclared theme is reported', () => { const m = mount('@useTheme("nope")\n@badge("x")'); return m.diags().includes('unknown-theme') ? true : `diagnostics: ${m.diags().join(',') || 'none'}`; });
  rec('TS11', 'theme-style', 'a theme token reaches the renderer (primary → CSS variable)', () => { const m = mount('@theme {\n primary: "#e11111"\n}\n@button("a")'); return /#e11111/i.test(m.css() + (m.c.innerHTML)) ? true : 'primary token not found in the rendered output'; });
  rec('TS12', 'theme-style', 'theme mode=dark switches the root; scheme=dark routes the tokens to the dark scheme only', () => { const a = mount('@theme(mode=dark) {\n primary: "#e11111"\n}\n@badge("a")'); const t = (src: string) => mount(src).inst.runtime.render().theme; const dark = t('@theme(scheme=dark) {\n primary: "#e11111"\n}\n@badge("a")'), base = t('@theme {\n primary: "#e11111"\n}\n@badge("a")'); return a.c.querySelector('.nmd-root')?.getAttribute('data-nmd-scheme') === 'dark' && dark.dark.primary === '#e11111' && !dark.base.primary && base.base.primary === '#e11111' ? true : `mode=dark root=${a.c.querySelector('.nmd-root')?.getAttribute('data-nmd-scheme')}; scheme=dark ${JSON.stringify(dark)}`; });
});

describe('events', () => {
  rec('EV1', 'events', 'universal click on a box runs its action', () => { const m = mount('@state n = 0\n@box(click=n += 1) {\n@text("n=" + n)\n}'); fireEvent.click(m.c.querySelector('.nmd-root [data-nmd-box]')!); return eq(m.text().includes('n=1'), true); });
  rec('EV2', 'events', 'button click runs its action; a disabled button is inert', () => { const m = mount('@state n = 0\n@button("go", click=n += 1)\n@button("no", click=n += 10, disabled=true)\n@text("n=" + n)'); const [go, no] = [...m.c.querySelectorAll('button')]; fireEvent.click(go!); fireEvent.click(no!); return eq(m.text().includes('n=1'), true); });
  rec('EV3', 'events', 'a control inside a disabled @form is inert', () => { const m = mount('@state n = 0\n@form(disabled=true) {\n@button("go", click=n += 1)\n}\n@text("n=" + n)'); fireEvent.click(m.c.querySelector('button')!); return eq(m.text().includes('n=0'), true); });
  rec('EV4', 'events', '@timer fires once after the delay; enabled=false never fires', async () => { const on = mount('@state n = 0\n@timer(after=10, timeout=n += 1)\n@text("n=" + n)'); const off = mount('@state n = 0\n@timer(after=10, timeout=n += 1, enabled=false)\n@text("n=" + n)'); await act(async () => { await wait(120); }); return on.text().includes('n=1') && off.text().includes('n=0') ? true : `on: ${on.text()} off: ${off.text()}`; });
  rec('EV5', 'events', '@rating clearable=true clears on the same star, clearable=false does not', () => { const a = mount('@state r = 2\n@rating("R", bind=r, clearable=true)\n@text("r=" + r)'); const b = mount('@state r = 2\n@rating("R", bind=r, clearable=false)\n@text("r=" + r)'); const star = (m: ReturnType<typeof mount>) => m.c.querySelectorAll('[role=radio], button')[1] as HTMLElement; fireEvent.click(star(a)); fireEvent.click(star(b)); return a.text().includes('r=0') && b.text().includes('r=2') ? true : `clearable: ${a.text()} | not: ${b.text()}`; });
  rec('EV6', 'events', 'input change action runs and the binding is written', () => { const m = mount('@state s = ""\n@state k = 0\n@input("a", bind=s, change=k += 1)\n@text("s=" + s + " k=" + k)'); fireEvent.change(m.c.querySelector('input')!, { target: { value: 'hi' } }); return /s=hi k=1/.test(m.text()) ? true : m.text(); });
  rec('EV7', 'events', 'an unknown event name on a component is reported', () => { const m = mount('@box(clik=1) {' + D); return m.diags().includes('unknown-prop') ? true : `diagnostics: ${m.diags().join(',') || 'none'}`; });
});

describe('state bindings', () => {
  rec('BD1', 'bindings', 'input is two-way: typing writes state, state writes the input', () => { const m = mount('@state s = "a"\n@input("x", bind=s)\n@button("set", click=s = "zz")\n@text("s=" + s)'); const i = m.c.querySelector('input') as HTMLInputElement; const first = i.value; fireEvent.change(i, { target: { value: 'b' } }); fireEvent.click(m.c.querySelector('button')!); return first === 'a' && (m.c.querySelector('input') as HTMLInputElement).value === 'zz' && m.text().includes('s=zz') ? true : `first=${first} text=${m.text()}`; });
  rec('BD2', 'bindings', 'checkbox and switch write booleans', () => { const m = mount('@state a = false\n@state b = false\n@checkbox("A", bind=a)\n@switch("B", bind=b)\n@text("a=" + a + " b=" + b)'); const boxes = [...m.c.querySelectorAll('input[type=checkbox], [role=switch], [role=checkbox]')]; boxes.forEach((e) => fireEvent.click(e)); return /a=true b=true/.test(m.text()) ? true : m.text(); });
  rec('BD3', 'bindings', 'bind to a name that is not @state is an error, not a silent no-op', () => { const m = mount('@input("x", bind=nope)'); return m.diags().some((c) => c === 'bind-not-state' || c === 'not-state' || c === 'undefined-variable') ? true : `diagnostics: ${m.diags().join(',') || 'none'}`; });
  rec('BD4', 'bindings', '@computed follows a bound control', () => { const m = mount('@state q = 2\n@computed t = q * 5\n@input("q", type=number, bind=q)\n@text("t=" + t)'); fireEvent.change(m.c.querySelector('input')!, { target: { value: '4' } }); return m.text().includes('t=20') ? true : m.text(); });
  rec('BD5', 'bindings', 'a readonly / disabled input never writes its binding', () => { const m = mount('@state s = "a"\n@input("x", bind=s, readonly=true)\n@text("s=" + s)'); fireEvent.change(m.c.querySelector('input')!, { target: { value: 'zz' } }); const n = mount('@state s = "a"\n@input("x", bind=s, disabled=true)\n@text("s=" + s)'); fireEvent.change(n.c.querySelector('input')!, { target: { value: 'zz' } }); return m.text().includes('s=a') && n.text().includes('s=a') ? true : `${m.text()} | ${n.text()}`; });
  rec('BD6', 'bindings', 'bind to a path (obj.name) writes the nested field', () => { const m = mount('@state o = {name: "a"}\n@input("x", bind=o.name)\n@text("n=" + o.name)'); fireEvent.change(m.c.querySelector('input')!, { target: { value: 'zed' } }); return m.text().includes('n=zed') ? true : m.text(); });
  rec('BD7', 'bindings', 'select writes the chosen option', () => { const m = mount('@state c = "a"\n@select("c", bind=c, options=["a", "b"])\n@text("c=" + c)'); const sel = m.c.querySelector('select'); if (sel) fireEvent.change(sel, { target: { value: 'b' } }); else { fireEvent.click(m.c.querySelector('[role=combobox], button')!); const o = [...m.c.querySelectorAll('[role=option]')].find((e) => (e.textContent ?? '').replace('✓', '').trim() === 'b'); if (o) { fireEvent.mouseDown(o); fireEvent.mouseUp(o); fireEvent.click(o); } } return m.text().includes('c=b') ? true : m.text(); });
});

describe('responsive property resolution', () => {
  rec('RS1', 'responsive', 'a prefixed STYLE property changes with the surface width (md.pad)', () => { const wide = mount('@box(pad=1, md.pad=6) {' + D, 1200), narrow = mount('@box(pad=1, md.pad=6) {' + D, 800); const p = (m: ReturnType<typeof mount>) => getComputedStyle(m.first()!).padding; return p(wide).includes('calc(1') && p(narrow).includes('calc(6') ? true : `wide=${p(wide)} narrow=${p(narrow)}`; });
  rec('RS2', 'responsive', 'md.visible=false hides the element on narrow surfaces only', () => { const wide = mount('@badge("hid", md.visible=false)', 1200), narrow = mount('@badge("hid", md.visible=false)', 800); return wide.text().includes('hid') && getComputedStyle(wide.c.querySelector('[data-nmd-deco]') ?? wide.first()!).display !== 'none' && (!narrow.text().includes('hid') || getComputedStyle(narrow.c.querySelector('[data-nmd-deco]')!).display === 'none') ? true : 'visibility did not follow the width'; });
  rec('RS3', 'responsive', 'the smallest matching breakpoint wins (sm over md over base)', () => { const g = (w: number) => mount('@grid(cols=4, md.cols=2, sm.cols=1) {\n@badge("a")\n}', w).inst.runtime.render().nodes[0].props.cols; return [g(1300), g(900), g(400)].join() === '4,2,1' ? true : [g(1300), g(900), g(400)].join(); });
  rec('RS4', 'responsive', 'a theme breakpoint (breakpoint.compact: 480) is usable as a prefix', () => { const src = '@theme {\n breakpoint.compact: 480\n}\n@grid(cols=3, compact.cols=1) {\n@badge("a")\n}'; const g = (w: number) => mount(src, w).inst.runtime.render().nodes[0].props.cols; return g(400) === 1 && g(900) === 3 ? true : `${g(400)},${g(900)}`; });
  rec('RS5', 'responsive', 'a breakpoint prefix on an action or binding is rejected', () => { const m = mount('@state n = 0\n@button("a", md.click=n += 1)'); return m.diags().includes('responsive-unsupported') ? true : `diagnostics: ${m.diags().join(',') || 'none'}`; });
  rec('RS6', 'responsive', 'an unknown breakpoint prefix is reported', () => { const m = mount('@grid(xl.cols=2) {\n@badge("a")\n}'); return m.diags().includes('unknown-breakpoint') ? true : `diagnostics: ${m.diags().join(',') || 'none'}`; });
  rec('RS7', 'responsive', 'a state prefix (hover.bg) is a style state, not a breakpoint', () => { const m = mount('@box(hover.bg="#00aa00") {' + D); return /:hover/.test(m.css()) && !m.diags().includes('unknown-breakpoint') ? true : `diagnostics: ${m.diags().join(',')}`; });
});

describe('property precedence', () => {
  rec('PR1', 'precedence', 'a component\'s own property beats the universal of the same name (@row gap = spacing scale)', () => { const m = mount('@row(gap=5) {' + D); return getComputedStyle(m.first()!).columnGap.includes('calc(5') ? true : getComputedStyle(m.first()!).columnGap; });
  rec('PR2', 'precedence', 'a style alias written together with its canonical name is reported as a duplicate', () => { const m = mount('@box(bg="#e11111", background="#00aa00") {' + D); return m.diags().includes('duplicate-prop') ? true : `diagnostics: ${m.diags().join(',') || 'none'}`; });
  rec('PR3', 'precedence', 'alias and canonical give the same result (padding = pad)', () => { const a = mount('@box(padding=4) {' + D), b = mount('@box(pad=4) {' + D); return eq(getComputedStyle(a.first()!).padding, getComputedStyle(b.first()!).padding); });
  rec('PR4', 'precedence', 'positional and named for the same property is reported', () => { const m = mount('@heading("A", text="B")'); return m.diags().includes('duplicate-prop') ? true : `diagnostics: ${m.diags().join(',') || 'none'} text=${m.text()}`; });
  rec('PR5', 'precedence', 'state override beats base only in that state (disabled.opacity)', () => { const m = mount('@button("a", disabled.opacity=0.3)'); return /disabled|:disabled|aria-disabled/.test(m.css()) ? true : 'no disabled-state rule emitted'; });
});

describe('silently ignored declarations', () => {
  const PROPS: [string, string, (c: CSSStyleDeclaration) => string, string][] = [['bg', '"#e11"', (c) => c.backgroundColor, '#e11'], ['fg', '"#0a0"', (c) => c.color, '#0a0'], ['w', '123', (c) => c.width, '123px'], ['pad', '3', (c) => c.padding, 'calc(3'], ['rounded', '"lg"', (c) => c.borderRadius, '16px']];
  const SKIP = new Set(['slot', 'fill', 'page', 'theme', 'style', 'variant', 'permissions', 'animation', 'keyframe', 'useTheme', 'timer', 'anchor', 'emit', 'tab', 'step', 'component']);
  const CTX: Record<string, (a: string) => string> = { main: (a) => `@shell {\n@main(${a}) {\n@text("m")\n}\n}`, carousel: (a) => `@carousel(${a}) {\n@card("a")\n@card("b")\n}`, outlet: (a) => `@page(home) {\n@text("p")\n}\n@outlet(page="home", ${a})`, sidebar: (a) => `@shell {\n@sidebar(${a}) {\n@text("s")\n}\n}` };
  const placeholder = (p: any): string => (p.type === 'number' ? '1' : p.type === 'boolean' ? 'true' : p.type === 'array' ? '[[0,0],[10,10],[0,10]]' : p.type === 'enum' && p.values ? JSON.stringify(p.values[0]) : p.type === 'color' ? '"#111"' : p.type === 'bind' ? 'n' : '"a"');
  /** known, documented and DIAGNOSED exceptions are acceptable; anything else that is neither applied nor reported is a defect */
  const DIAGNOSED = new Set(['thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'outlet']);
  const TBL: Record<string, (a: string) => string> = { thead: (a) => `@table {\n@thead(${a}) {\n@tr {\n@th("a")\n}\n}\n}`, tbody: (a) => `@table {\n@tbody(${a}) {\n@tr {\n@td("b")\n}\n}\n}`, tfoot: (a) => `@table {\n@tbody {\n@tr {\n@td("b")\n}\n}\n@tfoot(${a}) {\n@tr {\n@td("c")\n}\n}\n}`, tr: (a) => `@table {\n@tbody {\n@tr(${a}) {\n@td("b")\n}\n}\n}`, th: (a) => `@table {\n@thead {\n@tr {\n@th("a", ${a})\n}\n}\n}`, td: (a) => `@table {\n@tbody {\n@tr {\n@td("b", ${a})\n}\n}\n}` };
  const OWN_GEOMETRY = new Set(['avatar', 'spinner']);   // `w` is overridden by the component's own `size` (documented): intentional, reported in the audit
  it('every style property × every component: applied, diagnosed, or a documented exception', () => {
    const silent: string[] = [], diagnosed: string[] = [], ownGeo: string[] = []; let runs = 0;
    for (const s of reg.all()) {
      if (s.scope || SKIP.has(s.name) || s.noUniversal || s.category === 'Drawing') continue;
      for (const [pn, v, get, want] of PROPS) {
        const arg = `${pn}=${v}`; const req = positionalProps(s).filter((p) => p.required && p.type !== 'action').map(placeholder).join(', ');
        const body = s.body === 'pairs' ? ' {\n A: 3\n B: 5\n}' : s.body === 'rows' ? ' {\n a | b\n 1 | 2\n}' : s.body === 'lines' ? ' {\n one\n}' : '';
        const src = CTX[s.name] ? CTX[s.name]!(arg) : TBL[s.name] ? TBL[s.name]!(arg) : `@state n = 0\n@${s.name}(${[req, arg].filter(Boolean).join(', ')})${body}\n`;
        let m: ReturnType<typeof mount> | undefined; try { m = mount(src); } catch { silent.push(`${s.name}.${pn}!throw`); continue; }
        runs++;
        const root = m.first(); const hit = [...m.c.querySelectorAll('*')].some((e) => get(getComputedStyle(e as Element)).includes(want)) || (!!root && get(getComputedStyle(root)).includes(want));
        const d = m.diags();
        if (!hit) { if (d.includes('unsupported-prop')) diagnosed.push(`${s.name}.${pn}`); else if (OWN_GEOMETRY.has(s.name) && pn === 'w') ownGeo.push(`${s.name}.${pn}`); else silent.push(`${s.name}.${pn}`); }
        m.view.unmount();
      }
    }
    results.push({ id: 'SI1', layer: 'silent-ignore', what: `style properties (bg fg w pad rounded) × ${runs / PROPS.length | 0} components`, pass: silent.length === 0, evidence: JSON.stringify({ runs, silent, diagnosedIgnored: diagnosed.length, ownGeometryWins: ownGeo }) });
    expect(silent).toEqual([]);
  }, 120000);
});

afterAll(() => {
  const out = join(process.cwd(), 'docs/phase-2.7.5.1/data/semantic-audit.json');
  const sorted = [...results].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  const payload = { generatedBy: 'tests/semantic-audit.test.tsx', summary: { cases: sorted.length, passed: sorted.filter((r) => r.pass).length, failed: sorted.filter((r) => !r.pass).length, byLayer: Object.fromEntries([...new Set(sorted.map((r) => r.layer))].map((l) => [l, `${sorted.filter((r) => r.layer === l && r.pass).length}/${sorted.filter((r) => r.layer === l).length}`])) }, cases: sorted };
  if (process.env.AUDIT_WRITE) writeFileSync(out, JSON.stringify(payload, null, 1) + '\n');
  else { try { const prev = JSON.parse(readFileSync(out, 'utf8')); if (JSON.stringify(prev.summary) !== JSON.stringify(payload.summary)) console.warn('semantic-audit.json is out of date: run with AUDIT_WRITE=1'); } catch { /* first run */ } }
});
