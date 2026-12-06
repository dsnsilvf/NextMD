// @vitest-environment happy-dom
// Phase 2.7.5.1.1 — evidence for the properties that showed "no observable effect" in a minimal document (the 264 residual findings of 2.7.5.1).
// Each case builds the context the property needs (data, siblings, state, an opened menu, a keyboard/pointer interaction) and reads what changed.
// `AUDIT_WRITE=1 npx vitest run tests/residual-audit.test.tsx` writes docs/phase-2.7.5.1.1/data/residual-evidence.json (id -> class + evidence), which
// scripts/audit-registry.ts reads: a residual finding with no passing evidence entry stays UNCLASSIFIED and fails the audit.
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHost } from '@nextmd/host';
import { NextMDView, planTimeline } from '@nextmd/renderer-react';
import { compile, createRuntime, CHART_INAPPLICABLE } from '@nextmd/runtime';
import { createDefaultRegistry } from '@nextmd/components';

afterEach(cleanup);
const reg = createDefaultRegistry();
type Cls = 'Working as intended' | 'Context-dependent behavior' | 'Intentional limitation' | 'Confirmed defect' | 'Dead or unsupported property';
interface Ev { id: string; cls: Cls; pass: boolean; evidence: string; fix?: string }
const evs: Ev[] = [];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const norm = (h: string) => h.replace(/:r[0-9a-z]+:/g, '').replace(/nmd-g\d+/g, 'g');

function mount(src: string, width = 800) {
  const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never);
  inst.runtime.setSurface({ width });
  const view = render(createElement(NextMDView, { runtime: inst.runtime, allowUnisolated: true } as never));
  const diags = () => [...compile(src, reg).diagnostics, ...inst.runtime.render().diagnostics].filter((d: any) => d.severity !== 'info').map((d: any) => d.code as string);
  const all = () => [...compile(src, reg).diagnostics, ...inst.runtime.render().diagnostics].map((d: any) => `${d.severity}:${d.code}`);
  return { inst, view, diags, all, c: view.container as HTMLElement, html: () => norm(view.container.innerHTML), text: () => (view.container.textContent ?? '').replace(/\s+/g, ' ') };
}
/** `ids`: every residual finding this case is the evidence for. The function returns true or a string describing what was seen instead. */
function ev(ids: string[], cls: Cls, what: string, f: () => string | true | Promise<string | true>, fix?: string) {
  it(`${ids.join(' ')} — ${what}`, async () => {
    let r: string | true; try { r = await f(); } catch (e) { r = `threw: ${(e as Error).message.slice(0, 200)}`; }
    for (const id of ids) evs.push({ id, cls, pass: r === true, evidence: what, ...(fix ? { fix } : {}) });
    expect(r).toBe(true);
  });
}
const differs = (a: string, b: string, what = 'the two renders are identical') => (norm(mount(a).c.innerHTML) !== norm(mount(b).c.innerHTML) ? true : what);
const eq = (a: unknown, b: unknown) => (JSON.stringify(a) === JSON.stringify(b) ? true : `got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
const pair = (id: string, mk: (v: string) => string, a: string, b: string, cls: Cls, why: string, fix?: string) => ev([id], cls, why, () => differs(mk(a), mk(b), `${id}: ${a} and ${b} render the same`), fix);

afterAll(() => {
  if (!process.env.AUDIT_WRITE) return;
  const dir = join(process.cwd(), 'docs/phase-2.7.5.1.1/data'); mkdirSync(dir, { recursive: true });
  const rows = [...evs].sort((a, b) => a.id.localeCompare(b.id));
  writeFileSync(join(dir, 'residual-evidence.json'), JSON.stringify({ generatedBy: 'tests/residual-audit.test.tsx (AUDIT_WRITE=1)', count: rows.length, evidence: rows }, null, 1) + '\n');
});

const click = (e: Element) => fireEvent.click(e);
const opt = '["a", "b", "c"]';

describe('structure: the property needs a parent, bound state or options to act on', () => {
  pair('tab.title', (v) => `@tabs {\n@tab(title="${v}") {\nx\n}\n}`, 'T1', 'T2', 'Context-dependent behavior', 'a @tab draws only inside @tabs; there its title is the visible tab label');
  pair('select.options', (v) => `@state n = "a"\n@select(bind=n, options=${v})`, '["a","b"]', '["x","y","z"]', 'Context-dependent behavior', 'needs a bound state; the options become the <option> list');
  pair('radio.readonly', (v) => `@state n = "a"\n@radio(bind=n, options=["a","b"], readonly=${v})`, 'true', 'false', 'Context-dependent behavior', 'needs options and a binding (readonly disables the radios)');
  pair('radio.required', (v) => `@state n = "a"\n@radio(label="L", bind=n, options=["a","b"], required=${v})`, 'true', 'false', 'Context-dependent behavior', 'needs a label to carry the asterisk / aria-required');
  pair('checkboxgroup.readonly', (v) => `@state n = []\n@checkboxgroup(bind=n, options=["a","b"], readonly=${v})`, 'true', 'false', 'Context-dependent behavior', 'needs options and a binding');
  pair('checkboxgroup.required', (v) => `@state n = []\n@checkboxgroup(label="L", bind=n, options=["a","b"], required=${v})`, 'true', 'false', 'Context-dependent behavior', 'needs a label to carry the asterisk / aria-required');
  pair('buttongroup.variant', (v) => `@state n = "a"\n@buttongroup(bind=n, options=["a","b"], variant=${v})`, 'outline', 'ghost', 'Context-dependent behavior', 'applies to the buttons made from `options` (a group of child @button keeps each button\'s own variant)');
  pair('buttongroup.color', (v) => `@state n = "a"\n@buttongroup(bind=n, options=["a","b"], color=${v})`, 'green', 'red', 'Context-dependent behavior', 'applies to the buttons made from `options`');
  pair('buttongroup.size', (v) => `@state n = "a"\n@buttongroup(bind=n, options=["a","b"], size=${v})`, 'sm', 'lg', 'Context-dependent behavior', 'applies to the buttons made from `options`');
  pair('buttongroup.disabled', (v) => `@state n = "a"\n@buttongroup(bind=n, options=["a","b"], disabled=${v})`, 'true', 'false', 'Context-dependent behavior', 'applies to the buttons made from `options`');
  pair('segmented.color', (v) => `@state n = "a"\n@segmented(bind=n, options=["a","b"], color=${v})`, 'green', 'red', 'Context-dependent behavior', 'needs options (the selected segment takes the accent)');
  pair('segmented.size', (v) => `@state n = "a"\n@segmented(bind=n, options=["a","b"], size=${v})`, 'sm', 'lg', 'Context-dependent behavior', 'needs options');
  pair('rating.required', (v) => `@state n = 1\n@rating(label="L", bind=n, required=${v})`, 'true', 'false', 'Context-dependent behavior', 'needs a label to carry the asterisk / aria-required');
  pair('pagination.pageSize', (v) => `@state n = 1\n@pagination(100, pageSize=${v}, bind=n)`, '10', '25', 'Context-dependent behavior', 'needs a `total` larger than one page: the page count changes');
  pair('image.ratio', (v) => `@image("data:image/png;base64,iVBORw0KGgo=", ratio="${v}")`, '16/9', '1/1', 'Context-dependent behavior', 'needs an allowed image source (the probe document is blocked by policy)');
  pair('drawer.side', (v) => `@state o = true\n@drawer(bind=o, side=${v}) {\nx\n}`, 'left', 'right', 'Context-dependent behavior', 'needs the drawer to be open (bound state true)');
  pair('sidebar.side', (v) => `@shell {\n@sidebar(side=${v}) {\n@text("s")\n}\n}`, 'left', 'right', 'Context-dependent behavior', 'lives inside @shell');
  pair('navigation.direction', (v) => `@navigation(direction=${v}) {\n@navitem("a")\n}`, 'row', 'column', 'Context-dependent behavior', 'needs @navitem children');
  pair('splitpane.direction', (v) => `@splitpane(direction=${v}) {\n@box {\nA\n}\n@box {\nB\n}\n}`, 'row', 'column', 'Context-dependent behavior', 'needs two panes');
  pair('scrollarea.direction', (v) => `@scrollarea(direction=${v}, height=100) {\nA\n}`, 'x', 'both', 'Context-dependent behavior', '`direction` is a free string documented as "y | x | both": the generic probe sampled "a"/"b", which both mean the default (y)');
  pair('scope.theme', (v) => `@theme(a) {\n primary: "#e11"\n}\n@theme(b) {\n primary: "#0a0"\n}\n@scope(theme="${v}") {\n@button("x")\n}`, 'a', 'b', 'Context-dependent behavior', 'needs declared @theme blocks to choose from');
  ev(['dropdown.align', 'split.align'], 'Context-dependent behavior', 'the alignment is that of the OPENED menu (left-0 vs right-0)', () => {
    for (const c of ['dropdown', 'split']) {
      const menu = (al: string) => { const m = mount(`@${c}("D", align=${al}) {\n@item("x")\n}`); const b = c === 'split' ? m.c.querySelector('[aria-haspopup=menu]')! : m.c.querySelector('button')!; click(b); return m.c.querySelector('[role=menu]')!.className; };
      const l = menu('left'), r = menu('right'); if (!/\bleft-0\b/.test(l) || !/\bright-0\b/.test(r)) return `${c}: left=${l} right=${r}`;
    }
    return true;
  });
  ev(['item.text', 'item.icon', 'item.color', 'item.disabled'], 'Context-dependent behavior', '@item draws only inside an opened @dropdown/@split menu; there text, icon, tone and disabled are all visible', () => {
    const menu = (extra: string) => { const m = mount(`@dropdown("D") {\n@item(${extra})\n}`); click(m.c.querySelector('button')!); return norm(m.c.querySelector('[role=menu]')!.innerHTML); };
    const a = menu('"one"'), b = menu('"two"');
    if (a === b) return 'text does not change the item';
    if (menu('"x", icon="check"') === menu('"x"')) return 'icon does not change the item';
    if (menu('"x", color=danger') === menu('"x"')) return 'color does not change the item';
    const d = mount('@state n = 0\n@dropdown("D") {\n@item("x", disabled=true, click=n += 1)\n}\n@text("n=" + n)'); click(d.c.querySelector('button')!);
    const it = d.c.querySelector('[role=menuitem]') as HTMLButtonElement; if (!it.disabled) return 'disabled item is not disabled'; click(it);
    return d.text().includes('n=0') ? true : 'disabled item still ran its action';
  });
});

describe('interaction: the property changes what a click / key does', () => {
  ev(['accordions.multiple'], 'Context-dependent behavior', 'multiple=true keeps several items open, multiple=false only the last opened', () => {
    const open = (m: boolean) => { const x = mount(`@accordions(multiple=${m}) {\n@accordion("a") {\nA\n}\n@accordion("b") {\nB\n}\n}`); const hs = [...x.c.querySelectorAll('[aria-expanded]')]; click(hs[0]!); click(hs[1]!); return [...x.c.querySelectorAll('[aria-expanded]')].map((h) => h.getAttribute('aria-expanded')); };
    return eq([open(true), open(false)], [['true', 'true'], ['false', 'true']]);
  });
  ev(['slider.step'], 'Context-dependent behavior', 'step sets the keyboard increment of the thumb (ArrowRight: +1 vs +25)', () => {
    const v = (st: number) => { const m = mount(`@state n = 50\n@slider(bind=n, min=0, max=100, step=${st})\n@text("n=" + n)`); fireEvent.keyDown(m.c.querySelector('[role=slider]')!, { key: 'ArrowRight' }); return /n=(\d+)/.exec(m.text())?.[1]; };
    return eq([v(1), v(25)], ['51', '75']);
  });
  ev(['rangeslider.step'], 'Context-dependent behavior', 'step sets the keyboard increment of the thumbs', () => {
    const v = (st: number) => { const m = mount(`@state n = [10, 50]\n@rangeslider(bind=n, min=0, max=100, step=${st})`); fireEvent.keyDown(m.c.querySelectorAll('[role=slider]')[0]!, { key: 'ArrowRight' }); return m.inst.runtime.snapshot().state.n; };
    return eq([v(1), v(25)], [[11, 50], [25, 50]]);
  });
  ev(['counter.step'], 'Context-dependent behavior', 'step is the amount of one + click', () => {
    const v = (st: number) => { const m = mount(`@state n = 1\n@counter(bind=n, step=${st})\n@text("n=" + n)`); const plus = [...m.c.querySelectorAll('button')].at(-1)!; click(plus); return /n=(\d+)/.exec(m.text())?.[1]; };
    return eq([v(1), v(5)], ['2', '6']);
  });
  ev(['segmented.readonly'], 'Context-dependent behavior', 'readonly=true: clicking another segment does not write the binding', () => {
    const v = (ro: boolean) => { const m = mount(`@state n = "a"\n@segmented(bind=n, options=["a","b"], readonly=${ro})\n@text("n=" + n)`); click(m.c.querySelectorAll('button')[1]!); return /n=(\w)/.exec(m.text())?.[1]; };
    return eq([v(true), v(false)], ['a', 'b']);
  });
  ev(['form.submitText', 'form.resetText'], 'Context-dependent behavior', 'the submit / reset buttons exist only when the form has a `submit` / `reset` action; there their text is submitText / resetText', () => {
    const f = (a: string) => mount(`@state n = 0\n@form(${a}, submit=n += 1, reset=n = 0) {\n@input("a")\n}`).c.querySelector(`button[type=${a.startsWith('submit') ? 'submit' : 'reset'}]`)?.textContent;
    const bare = mount('@form {\n@input("a")\n}').c.querySelector('button[type=submit],button[type=reset]');
    return eq([f('submitText="S1"'), f('submitText="S2"'), f('resetText="R1"'), f('resetText="R2"'), bare], ['S1', 'S2', 'R1', 'R2', null]);
  });
  ev(['datepicker.min', 'datepicker.max'], 'Context-dependent behavior', 'min / max disable the days outside the range in the OPENED calendar', () => {
    const days = (a: string) => { const m = mount(`@state d = "2024-05-10"\n@datepicker(bind=d, ${a})`); click(m.c.querySelector('button')!); return [...m.c.querySelectorAll('button[id]')].filter((b) => (b as HTMLButtonElement).disabled).length; };
    const none = days('label="x"'), lo = days('min="2024-05-09"'), hi = days('max="2024-05-11"');
    return lo > none && hi > none ? true : `disabled days: none=${none} min=${lo} max=${hi}`;
  });
  ev(['combobox.options', 'combobox.emptyText', 'multiselect.options', 'multiselect.emptyText'], 'Context-dependent behavior', 'the list exists only when opened: options fill it, emptyText shows when nothing matches', () => {
    for (const c of ['combobox', 'multiselect']) {
      const init = c === 'combobox' ? '"a"' : '[]';
      const m = mount(`@state n = ${init}\n@${c}(bind=n, options=["apple","pear"], emptyText="NOTHING")`); const trig = m.c.querySelector('[role=combobox]') as HTMLElement; click(trig); const o = m.c.querySelectorAll('[role=option]').length;
      const inp = m.c.querySelector('input') ?? trig; fireEvent.change(inp, { target: { value: 'zzz' } }); const txt = m.text();
      if (o < 2 || !txt.includes('NOTHING')) return `${c}: options=${o}, emptyText shown=${txt.includes('NOTHING')}`;
      const m2 = mount(`@state n = ${init}\n@${c}(bind=n, options=["apple","pear"], emptyText="OTHER")`); click(m2.c.querySelector('[role=combobox]')!); fireEvent.change(m2.c.querySelector('input') ?? m2.c.querySelector('[role=combobox]')!, { target: { value: 'zzz' } });
      if (!m2.text().includes('OTHER') || m2.text().includes('NOTHING')) return `${c}: emptyText does not follow the property`;
    }
    return true;
  });
  ev(['multiselect.max'], 'Context-dependent behavior', 'max caps the number of selected values', () => {
    const v = (mx: number) => { const m = mount(`@state n = []\n@multiselect(bind=n, options=["a","b","c"], max=${mx})`); click(m.c.querySelector('[role=combobox]')!); for (let i = 0; i < 3; i++) { if (!m.c.querySelector('[role=listbox]')) click(m.c.querySelector('[role=combobox]')!); const o = m.c.querySelectorAll('[role=option]')[i]; if (o) fireEvent.mouseDown(o); } return (m.inst.runtime.snapshot().state.n as unknown[]).length; };
    return eq([v(1), v(3)], [1, 3]);
  });
  ev(['rating.clearable'], 'Context-dependent behavior', 'clearable=true clears on the current star (covered by the semantic audit EV5 as well)', () => {
    const v = (c: boolean) => { const m = mount(`@state r = 2\n@rating("R", bind=r, clearable=${c})\n@text("r=" + r)`); click(m.c.querySelectorAll('[role=radio]')[1]!); return /r=(\d)/.exec(m.text())?.[1]; };
    return eq([v(true), v(false)], ['0', '2']);
  });
  ev(['timer.enabled', 'timer.after'], 'Context-dependent behavior', 'behaviour over time: `after` delays the one-shot timeout, enabled=false never fires', async () => {
    const run = async (a: string) => { const m = mount(`@state n = 0\n@timer(${a}, timeout=n += 1)\n@text("n=" + n)`); const early = m.text().includes('n=1'); await act(async () => { await wait(120); }); return [early, m.text().includes('n=1')]; };
    return eq([await run('after=20'), await run('after=20, enabled=false'), await run('after=5000')], [[false, true], [false, false], [false, false]]);
  });
  ev(['timer.fps'], 'Context-dependent behavior', 'fps is the tick rate: a higher fps ticks more often in the same time', async () => {
    const run = async (fps: number) => { const m = mount(`@state n = 0\n@timer(fps=${fps}, tick=n += 1)\n@text("n=" + n)`); await act(async () => { await wait(400); }); return Number(/n=(\d+)/.exec(m.text())?.[1] ?? 0); };
    const lo = await run(2), hi = await run(30); return hi > lo ? true : `fps=2 ticked ${lo}, fps=30 ticked ${hi}`;
  });
});

describe('motion: @animate / @timeline need an id-targeted component and the Web Animations API', () => {
  const calls: { kf: Keyframe[]; o: KeyframeAnimationOptions }[] = [];
  const stub = () => { calls.length = 0; (Element.prototype as any).animate = function (kf: Keyframe[], o: KeyframeAnimationOptions) { calls.push({ kf, o }); return { finished: Promise.resolve(), cancel() {} }; }; };
  const play = async (src: string) => { stub(); mount(src); await act(async () => { await wait(10); }); return [...calls]; };
  const doc = (anim: string, tl = '') => `@badge("a", id=t)\n@timeline(${tl}) {\n${anim}\n}`;
  ev(['animate.opacity', 'animate.scale', 'animate.rotate', 'animate.dx', 'animate.dy'], 'Context-dependent behavior', 'each [from, to] pair becomes a keyframe of the Web Animation on the component with that id', async () => {
    const f = async (a: string) => JSON.stringify((await play(doc(`@animate(target=t, ${a}, duration=100)`)))[0]?.kf);
    const base = await f('opacity=[0, 1]'), sc = await f('scale=[1, 2]'), ro = await f('rotate=[0, 90]'), dx = await f('dx=[0, 30]'), dy = await f('dy=[0, 30]');
    const set = new Set([base, sc, ro, dx, dy]); return set.size === 5 && sc.includes('scale(2)') && ro.includes('rotate(90deg)') && dx.includes('translate(30px') && dy.includes('30px)') && base.includes('"opacity":1') ? true : `keyframes: ${[base, sc, ro, dx, dy].join(' | ')}`;
  });
  ev(['animate.duration', 'animate.delay', 'animate.easing'], 'Context-dependent behavior', 'duration / delay / easing reach the animation options', async () => {
    const o = (await play(doc('@animate(target=t, opacity=[0, 1], duration=700, delay=200, easing=\"ease-in\")')))[0]?.o;
    const l = (await play(doc('@animate(target=t, opacity=[0, 1], duration=700, delay=200, easing=linear)')))[0]?.o;
    return o?.duration === 700 && o?.delay === 200 && o?.easing === 'ease-in' && l?.easing === 'linear' ? true : JSON.stringify([o, l]);
  });
  ev(['timeline.play'], 'Context-dependent behavior', 'play=false cancels: the steps never start', async () => eq([(await play(doc('@animate(target=t, opacity=[0, 1])', 'play=true'))).length, (await play(doc('@animate(target=t, opacity=[0, 1])', 'play=false'))).length], [1, 0]));
  ev(['timeline.repeat'], 'Context-dependent behavior', 'repeat plays the whole sequence that many times', async () => eq([(await play(doc('@animate(target=t, opacity=[0, 1])', 'repeat=1'))).length, (await play(doc('@animate(target=t, opacity=[0, 1])', 'repeat=3'))).length], [1, 3]));
  ev(['timeline.name'], 'Context-dependent behavior', 'name labels the animationEnd event the timeline raises when it finishes (`event.animation`)', async () => {
    stub(); const m = mount(`@state w = ""\n@badge("a", id=t)\n@timeline(name="intro", done=w = event.animation) {\n@animate(target=t, opacity=[0, 1], duration=20)\n}\n@text("w=" + w)`);
    await act(async () => { await wait(60); }); return m.text().includes('w=intro') ? true : `text: ${m.text()}`;
  });
  it('planTimeline is the pure planner behind these steps (sanity)', () => { expect(typeof planTimeline).toBe('function'); });
});

describe('@emit: payload and into are read when the user triggers the button', () => {
  ev(['emit.payload', 'emit.into'], 'Context-dependent behavior', 'a click on the parent button sends {name, payload} to the host and tracks the request in the `into` state variable', () => {
    const run = (emit: string) => {
      const events: { name: string; payload: unknown; requestId: string }[] = [];
      const rt = createRuntime(compile(`@state r = null\n@button("go") {\n${emit}\n}`, reg).document, reg, { onEmit: (e: any) => events.push(e) });
      const view = render(createElement(NextMDView, { runtime: rt, allowUnisolated: true } as never)); click(view.container.querySelector('button')!);
      const pending = JSON.stringify(rt.snapshot().state.r); if (events[0]) rt.respond(events[0].requestId, { data: { ok: 1 } });
      return { events, pending, done: JSON.stringify(rt.snapshot().state.r) };
    };
    const a = run('@emit("e.a", { q: 1 }, "r")'), b = run('@emit("e.a", { q: 2 })'), c = run('@emit(name="e.a", payload={ q: 3 }, into="r")');
    return eq([a.events[0]?.payload, b.events[0]?.payload, c.events[0]?.payload, a.pending, a.done, b.pending, c.pending], [{ q: 1 }, { q: 2 }, { q: 3 }, '{"status":"pending"}', '{"status":"success","data":{"ok":1}}', 'null', '{"status":"pending"}']);
  });
});

describe('the label of a leaf is its first positional: `text=` is replaced by a block body', () => {
  const lab = (c: string, extra = '') => (v: string) => `@${c}(text="${v}"${extra})`;
  for (const [c, extra] of [['badge', ''], ['chip', ''], ['link', ', href="#a"'], ['navitem', '']] as const)
    pair(`${c}.text`, c === 'navitem' ? (v) => `@navigation {\n@navitem(text="${v}")\n}` : lab(c, extra), 'one', 'two', 'Context-dependent behavior', 'visible as the label once the component has no block body (a body replaces the label; the probe adds one to every container)');
  ev(['td.text', 'th.text'], 'Context-dependent behavior', 'a cell draws inside @table rows; its text is the cell content', () => {
    const t = (c: string, v: string) => `@table {\n@thead {\n@tr {\n@${c === 'th' ? 'th' : 'th'}(text="H")\n}\n}\n@tbody {\n@tr {\n@${c}(text="${v}")\n}\n}\n}`;
    return differs(t('td', 'one'), t('td', 'two')) === true && differs(t('th', 'one'), t('th', 'two')) === true ? true : 'cell text does not render';
  });
});

describe('the charts that share one option schema', () => {
  const data = 'A: 3\nB: 5\nC: 2';
  const ch = (kind: string, a: string) => `@chart.${kind}(${a}) {\n${kind === 'scatter' ? '1: 3\n2: 5\n3: 2' : data}\n}`;
  ev(['chart.area.format', 'chart.bar.format', 'chart.line.format', 'chart.donut.format', 'chart.pie.format', 'chart.radar.format', 'chart.scatter.format', 'chart.gauge.format'], 'Working as intended', '`format` is a free string documented as "number | currency | percent": the generic probe sampled "a"/"b" (both = number). With real values every chart changes (axis labels, data table, centre total)', () => {
    for (const k of ['area', 'bar', 'line', 'donut', 'pie', 'radar', 'scatter']) { const r = differs(ch(k, 'format=number'), ch(k, 'format=currency'), `${k}: format has no effect`); if (r !== true) return r; }
    const g = (f: string) => `@chart.gauge(value=42, format=${f})`; return differs(g('number'), g('percent'), 'gauge: format has no effect');
  });
});

describe('chart options a kind has nothing to draw with: no effect on the picture AND said once (info diagnostic)', () => {
  const body = (k: string) => (k === 'scatter' ? '1: 3\n2: 5\n3: 2\n4: 9' : 'A: 3\n B: 5\n C: 2\n D: 9');
  const chart = (k: string, a: string) => `@chart.${k}${a ? `(${a})` : ''} {\n${body(k.replace('chart.', ''))}\n}`;
  const VAL: Record<string, string[]> = { grid: ['false'], axes: ['false'], markers: ['false'], curve: ['true'], gradient: ['true'], ymin: ['-5'], ymax: ['50'], ticks: ['8'], radius: ['12'], stroke: ['6'], legend: ['true', 'false'], labels: ['true', 'false'], height: ['300', '90'], aspect: ['2', '0.5'] };
  for (const [name, opts] of Object.entries(CHART_INAPPLICABLE)) {
    const kind = name.replace('chart.', '');
    ev(opts.map((o) => `${name}.${o}`), 'Intentional limitation', `@${name}: ${opts.join(', ')} change nothing (the kind has no ${kind === 'donut' || kind === 'pie' ? 'axes, grid, points or domain' : 'such element'}) and each is reported as inapplicable-prop`, () => {
      const base = norm(mount(chart(kind, '')).c.innerHTML);
      for (const o of opts) for (const v of VAL[o] ?? []) {
        const m = mount(chart(kind, `${o}=${v}`));
        if (norm(m.c.innerHTML) !== base) return `${name}.${o}=${v} changed the picture: the option IS applicable`;
        if (!m.all().includes('info:inapplicable-prop')) return `${name}.${o}=${v}: no inapplicable-prop diagnostic`;
        if (m.diags().length) return `${name}.${o}=${v}: unexpected warning/error ${m.diags().join(',')}`;
      }
      return true;
    });
  }
  ev(['chart.bar.grid'], 'Working as intended', 'options a kind DOES draw are not reported (no false inapplicable-prop)', () => {
    for (const [kind, o, v] of [['bar', 'grid', 'false'], ['line', 'markers', 'false'], ['area', 'gradient', 'true'], ['donut', 'legend', 'false'], ['donut', 'stroke', '4'], ['scatter', 'axes', 'false'], ['radar', 'stroke', '4']] as const)
      if (mount(chart(kind, `${o}=${v}`)).all().includes('info:inapplicable-prop')) return `${kind}.${o} wrongly reported`;
    return true;
  });
  ev(['chart.line.labels', 'chart.area.labels'], 'Confirmed defect', 'labels="Show value labels" was accepted by line/area and never drawn; labels=true now writes the value above each point (default stays off)', () => {
    const t = (k: string, l: string) => { const m = mount(chart(k, l)); return [...m.c.querySelectorAll('svg text')].map((x) => x.textContent).filter((x) => /^\d+$/.test(x ?? '')); };
    for (const k of ['line', 'area']) { const on = t(k, 'labels=true'), off = t(k, 'labels=false'), def = t(k, ''); if (on.length < 4 || off.length !== def.length || on.length <= def.length) return `${k}: on=${on.length} off=${off.length} default=${def.length}`; }
    return true;
  }, 'packages/renderer-react/src/charts.tsx (Line): value labels');
});

describe('remaining single properties', () => {
  ev(['button.iconPosition'], 'Context-dependent behavior', 'needs an icon: iconPosition places it before or after the label', () => differs('@button("a", icon="check", iconPosition=left)', '@button("a", icon="check", iconPosition=right)'));
});

describe('drawing: every shared stroke / layer / placement property acts once it has something to act on', () => {
  const before: string[] = JSON.parse(readFileSync(join(process.cwd(), 'docs/phase-2.7.5.1.1/data/residual-before.json'), 'utf8')).ids;
  const REQ: Record<string, string> = { path: 'd="M0 0 L40 40"', node: 'label="n"', text: 'text="a"', icon: 'name="user"' };
  const STROKE = 'stroke="#111", fill="#eee", strokeWidth=2';
  const CTX: Record<string, { base?: string; before?: string; after?: string; a: string; b: string }> = {
    strokeWidth: { base: 'stroke="#111"', a: '1', b: '6' }, dash: { base: STROKE, a: 'true', b: '[4, 2]' }, shadow: { base: STROKE, a: '[2, 2, 4, "#000"]', b: '[6, 6, 10, "#f00"]' },
    maskOpacity: { base: 'mask="m"', before: '@rect(0, 0, 60, 60, id=m)\n', a: '0.2', b: '0.9' }, z: { after: '@rect(0, 0, 40, 40, id=o, fill="#00f")\n', a: '5', b: '-5' },
    gap: { base: 'rightOf="ref"', before: '@rect(0, 0, 30, 30, id=ref)\n', a: '10', b: '60' }, align: { base: 'rightOf="ref"', before: '@rect(0, 0, 30, 70, id=ref)\n', a: 'start', b: 'end' }, transition: { a: '0.5', b: '2' },
  };
  const svg = (comp: string, prop: string, v: string) => {
    const c = CTX[prop]!, req = REQ[comp.replace('canvas:', '')] ?? '';
    const args = [req, c.base, `${prop}=${v}`].filter(Boolean).join(', '); const el = comp === 'canvas:text' ? 'text' : comp;
    return norm(mount(`@canvas(100, 100) {\n${c.before ?? ''}@${el}(${args})\n${c.after ?? ''}}`).c.querySelector('svg')?.innerHTML ?? 'NO-SVG');
  };
  const groups = new Map<string, string[]>();
  for (const id of before) { const k = id.lastIndexOf('.'), comp = id.slice(0, k), prop = id.slice(k + 1); if (CTX[prop] && !['canvas', 'connect', 'chart', 'keyframe'].some((x) => comp === x || comp.startsWith('chart')) && reg.get(comp.replace('canvas:', ''))?.category === 'Drawing') (groups.get(prop) ?? groups.set(prop, []).get(prop)!).push(id); }
  for (const [prop, ids] of groups)
    ev(ids, 'Context-dependent behavior', `${prop}: ${prop === 'strokeWidth' ? 'needs a visible stroke' : prop === 'dash' || prop === 'shadow' ? 'needs a stroked, filled shape and a valid value' : prop === 'maskOpacity' ? 'needs `mask` pointing at a geometry shape' : prop === 'z' ? 'reorders only against an overlapping sibling' : prop === 'transition' ? 'is the CSS transition of the drawn element' : 'applies to relative placement (rightOf/…) against a sibling'} — two values give two different drawings`, () => {
      for (const id of ids) { const comp = id.slice(0, id.lastIndexOf('.')), a = svg(comp, prop, CTX[prop]!.a), b = svg(comp, prop, CTX[prop]!.b); if (a === b || a === 'NO-SVG') return `${id}: ${CTX[prop]!.a} and ${CTX[prop]!.b} draw the same`; }
      return true;
    });
  const conn = (a: string) => norm(mount(`@canvas(200, 100) {\n@rect(10, 10, 30, 30, id=a)\n@rect(100, 10, 30, 30, id=b)\n@connect(from="a", to="b"${a ? ', ' + a : ''})\n}`).c.querySelector('svg')!.innerHTML);
  ev(['connect.curve', 'connect.label', 'connect.stroke', 'connect.strokeWidth', 'connect.dash'], 'Context-dependent behavior', '@connect needs two existing ids; then curve / label / stroke / strokeWidth / dash each change the connector', () => {
    for (const [o, a, b] of [['curve', 'true', 'false'], ['label', '"x"', '"yy"'], ['stroke', '"#e11"', '"#0a0"'], ['strokeWidth', '1', '6'], ['dash', 'true', '[4, 2]']]) if (conn(`${o}=${a}`) === conn(`${o}=${b}`)) return `connect.${o}: ${a} and ${b} draw the same`;
    return true;
  });
  ev(['group.origin'], 'Context-dependent behavior', 'origin is the pivot of rotate/scale: it needs a rotation on a group with content', () => {
    const g = (o: string) => norm(mount(`@canvas(200, 200) {\n@group(rotate=30, origin=${o}) {\n@rect(0, 0, 30, 30)\n}\n}`).c.querySelector('svg')!.innerHTML);
    return g('[0, 0]') !== g('[50, 50]') ? true : 'origin does not move the pivot';
  });
  ev(['flow.direction'], 'Context-dependent behavior', 'needs children to lay out (row vs column)', () => {
    const f = (d: string) => norm(mount(`@canvas(200, 200) {\n@flow(direction=${d}) {\n@rect(0, 0, 30, 30)\n@rect(0, 0, 50, 20)\n}\n}`).c.querySelector('svg')!.innerHTML);
    return f('row') !== f('column') ? true : 'row and column draw the same';
  });
  ev(['canvas.padding'], 'Context-dependent behavior', 'padding is the margin around the content of an AUTO-FITTED canvas (no size)', () => {
    const v = (a: string) => /viewBox="([^"]*)"/.exec(mount(`@canvas(${a}) {\n@rect(10, 10, 30, 30)\n}`).c.innerHTML)?.[1];
    return v('padding=4') !== v('padding=30') && v('width=200, height=100, padding=4') === v('width=200, height=100, padding=30') ? true : `auto: ${v('padding=4')} / ${v('padding=30')}`;
  });
  ev(['canvas.width', 'canvas.height'], 'Confirmed defect', 'a fixed surface needs BOTH sides; one alone was ignored without a word and is now reported (unsupported-prop). Tests: audit-fixes.test.tsx', () => {
    const one = mount('@canvas(width=300) {\n@rect(0, 0, 10, 10)\n}'), both = mount('@canvas(width=300, height=150) {\n@rect(0, 0, 10, 10)\n}');
    return one.diags().includes('unsupported-prop') && !both.diags().includes('unsupported-prop') && /viewBox="0 0 300 150"/.test(both.c.innerHTML) ? true : 'diagnostic / size not as expected';
  });
  ev(['keyframe.opacity', 'keyframe.scale', 'keyframe.rotate', 'keyframe.dx', 'keyframe.dy', 'keyframe.bg', 'keyframe.border', 'keyframe.w', 'keyframe.h'], 'Context-dependent behavior', 'a @keyframe property lives in the definition of an @animation and shows only through the element that uses it (the CSS @keyframes text)', () => {
    const css = (a: string) => [...mount(`@animation(p) {\n@keyframe(offset=0%, opacity=0)\n@keyframe(offset=100%, ${a})\n}\n@badge("a", animate=p)`).c.querySelectorAll('style')].map((x) => x.textContent).join('');
    for (const [o, a, b] of [['opacity', '0.2', '0.8'], ['scale', '1.5', '2'], ['rotate', '45', '90'], ['dx', '10', '30'], ['dy', '10', '30'], ['bg', '"#e11"', '"#0a0"'], ['border', '"#e11"', '"#0a0"'], ['w', '50', '90'], ['h', '50', '90']]) if (css(`${o}=${a}`) === css(`${o}=${b}`)) return `keyframe.${o}: ${a} and ${b} give the same CSS`;
    return true;
  });
  ev(['outlet.home'], 'Dead or unsupported property', 'declared since the pages commit and never read: now implemented (chain page -> fallback -> home); tests in audit-fixes.test.tsx', () => mount('@page(a) {\n@text("AAA")\n}\n@outlet(page="zzz", home="a")').text().includes('AAA') ? true : 'home page not shown');
  ev(['chart.area.colors', 'chart.donut.colors', 'chart.line.colors', 'chart.pie.colors', 'chart.radar.colors', 'chart.scatter.colors'], 'Working as intended', '`colors` takes a LIST OF COLORS: the generic probe sampled [1, 2], which is not one (rejected by the renderer palette filter)', () => {
    for (const k of ['area', 'donut', 'line', 'pie', 'radar', 'scatter']) { const b = k === 'scatter' ? '1: 3\n2: 5\n3: 2' : 'A: 3\nB: 5\nC: 2'; const c = (a: string) => norm(mount(`@chart.${k}(colors=${a}) {\n${b}\n}`).c.innerHTML); if (c('["#e11", "#fa0"]') === c('["#0a0", "#00e"]')) return `${k}: colors has no effect`; }
    return true;
  });
});
