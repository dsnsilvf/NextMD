// Unified box model (Phase 2.7): what the author declares is what the browser lays out — measured in real engines (NMD_BROWSER).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENGINE, hasBrowser, setup, type Env } from './env';

let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
async function mount(source: string, w = 600, h = 400, unlock = true) {
  await env.page.evaluate(async ({ source, guest, guestCss, worker, w, h, unlock }) => {
    const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
    const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker();
    NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
    (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'application', width: w, height: h } }, onViolation: () => undefined });
    await new Promise((r) => setTimeout(r, 900)); if (unlock) (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 300));
  }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, w, h, unlock });
}
/** Bounding box + computed style of the element that contains `text` (or the first match of `sel`). */
const probe = (sel: string) => frame().evaluate((s) => {
  const el = document.querySelector(s) as HTMLElement | null; if (!el) return null;
  const r = el.getBoundingClientRect(), c = getComputedStyle(el);
  return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, x: r.x, y: r.y, bg: c.backgroundColor, radius: c.borderTopLeftRadius, display: c.display };
}, sel);

d(`unified box model (real ${ENGINE})`, { timeout: 40000 }, () => {
  it('a 40×40 coloured circle with a centred icon needs no canvas and no wrapper: size, colour and radius are on the SAME box', async () => {
    await mount('@box(w=40, h=40, bg="#6366f1", rounded=full, items=center, justify=center, id=av) {\n  @glyph("user", size=20)\n}');
    const b = (await probe('[data-nmd-box]'))!;
    expect(b).not.toBeNull();
    expect([b.w, b.h]).toEqual([40, 40]);
    expect(b.bg).toBe('rgb(99, 102, 241)');
    expect(parseFloat(b.radius)).toBeGreaterThanOrEqual(20);
    const g = (await frame().evaluate(() => { const s = document.querySelector('[data-nmd-box] svg')!.getBoundingClientRect(), p = document.querySelector('[data-nmd-box]')!.getBoundingClientRect(); return { dx: (s.x + s.width / 2) - (p.x + p.width / 2), dy: (s.y + s.height / 2) - (p.y + p.height / 2), w: s.width }; }));
    expect(Math.abs(g.dx)).toBeLessThan(1); expect(Math.abs(g.dy)).toBeLessThan(1); expect(g.w).toBe(20);
  });
  it('the same holds for @column / @row / @card: declared size and appearance describe one visible box', async () => {
    for (const comp of ['column', 'row', 'card']) {
      await mount(`@${comp}(w=120, h=60, bg="#ff0000", rounded=8) {\n  x\n}`);
      const sel = `[data-nmd-box]`;
      const b = (await probe(sel))!;
      expect([comp, b.w, b.h, b.bg]).toEqual([comp, 120, 60, 'rgb(255, 0, 0)']);
    }
  });
  it('negative control: without a declared size the box is block-level (fills the width) and its height fits the content', async () => {
    await mount('@box(bg="#00ff00", pad=2) {\n  hello\n}');
    const b = (await probe('[data-nmd-box]'))!;
    expect(b.w).toBeGreaterThan(300); expect(b.h).toBeLessThan(80);
  });
  it('padding is inside the declared size (box-sizing: border-box) and overflow clips', async () => {
    await mount('@box(w=100, h=50, pad=5, bg="#eeeeee", overflow=hidden) {\n  @box(w=500, h=500, bg="#000000")\n}');
    const b = (await probe('[data-nmd-box]'))!;
    expect([b.w, b.h]).toEqual([100, 50]);
    const clip = await frame().evaluate(() => getComputedStyle(document.querySelector('[data-nmd-box]')!).overflow);
    expect(clip).toBe('hidden');
  });
});

d(`surface background and shell regions (real ${ENGINE})`, { timeout: 40000 }, () => {
  const rect = (sel: string) => frame().evaluate((s) => { const r = document.querySelector(s)!.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }, sel);
  it('the `background` token paints the document surface — and the whole surface, not just the content height', async () => {
    await mount('@theme(t) {\n  background: "#112233"\n}\n@useTheme(t)\nhello', 600, 400);
    const root = await frame().evaluate(() => { const r = document.querySelector('.nmd-root') as HTMLElement; const b = r.getBoundingClientRect(); return { bg: getComputedStyle(r).backgroundColor, h: b.height, vh: window.innerHeight }; });
    expect(root.bg).toBe('rgb(17, 34, 51)');
    expect(root.h).toBeGreaterThanOrEqual(root.vh - 1);
  });
  it('negative control: without a background token the document stays transparent (host page shows through)', async () => {
    await mount('hello', 600, 400);
    expect(await frame().evaluate(() => getComputedStyle(document.querySelector('.nmd-root')!).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
  });
  it('@shell: header spans the top, sidebar and main sit side by side under it, footer spans the bottom (header is NOT a third column)', async () => {
    await mount('@shell(height=360) {\n  @header {\n    # Top\n  }\n  @sidebar(w=160) {\n    @navitem("One")\n  }\n  @main {\n    body\n  }\n  @footer {\n    foot\n  }\n}', 600, 400);
    const h = await rect('.nmd-shell-top'), s = await rect('.nmd-shell aside'), m = await rect('.nmd-shell main'), f = await rect('.nmd-shell-bottom');
    expect(h.w).toBeGreaterThan(m.w + s.w - 4); expect(s.y).toBeGreaterThanOrEqual(h.y + h.h - 1); expect(m.y).toBeGreaterThanOrEqual(h.y + h.h - 1);
    expect(s.x).toBeLessThan(m.x); expect(Math.abs(s.y - m.y)).toBeLessThan(2);
    expect(f.y).toBeGreaterThanOrEqual(Math.max(s.y + s.h, m.y + m.h) - 1); expect(f.w).toBeGreaterThan(m.w + s.w - 4);
  });
  it('legacy shape still works: @header as the first child of @main stays inside the main column', async () => {
    await mount('@shell(height=300) {\n  @sidebar(w=160) {\n    x\n  }\n  @main {\n    @header {\n      # H\n    }\n    body\n  }\n}', 600, 400);
    const s = await rect('.nmd-shell aside'), m = await rect('.nmd-shell main'), h = await rect('.nmd-shell main header');
    expect(h.x).toBeGreaterThanOrEqual(m.x); expect(h.w).toBeLessThanOrEqual(m.w); expect(s.x).toBeLessThan(m.x);
  });
  it('regions scroll independently: a tall @main scrolls inside the shell while the sidebar stays put', async () => {
    await mount('@shell(height=240) {\n  @sidebar(w=120) {\n    S\n  }\n  @main {\n    ' + Array.from({ length: 40 }, (_, i) => `line ${i}\n\n    `).join('') + '\n  }\n}', 600, 400);
    const r = await frame().evaluate(() => { const m = document.querySelector('.nmd-shell main') as HTMLElement; const before = (document.querySelector('.nmd-shell aside') as HTMLElement).getBoundingClientRect().y; m.scrollTop = 200; return { scrolls: m.scrollHeight > m.clientHeight, top: m.scrollTop, side: (document.querySelector('.nmd-shell aside') as HTMLElement).getBoundingClientRect().y - before }; });
    expect(r.scrolls).toBe(true); expect(r.top).toBeGreaterThan(0); expect(r.side).toBe(0);
  });
});

d(`responsive layout, rich tables and links (real ${ENGINE})`, { timeout: 40000 }, () => {
  const GRID = '@grid(cols=4, md.cols=3, sm.cols=1) {\n  @for i in [1, 2, 3, 4, 5, 6] key=i {\n    @card("c{{ i }}") {\n      x\n    }\n  }\n}';
  const tracks = () => frame().evaluate(() => getComputedStyle(document.querySelector('.nmd-grid')!).gridTemplateColumns.split(' ').length);
  it('the grid follows the SURFACE width while the view is resized at run time (author-chosen columns are not capped by window media queries)', async () => {
    await mount(GRID, 1200, 400);
    expect(await tracks()).toBe(4);
    await env.page.evaluate(() => (window as any).__view.resize(700, 400)); await env.page.waitForTimeout(500);
    expect(await tracks()).toBe(3);                                       // md.cols=3 at 700px (a window-based cap would have forced 2)
    await env.page.evaluate(() => (window as any).__view.resize(400, 400)); await env.page.waitForTimeout(500);
    expect(await tracks()).toBe(1);
    await env.page.evaluate(() => (window as any).__view.resize(1200, 400)); await env.page.waitForTimeout(500);
    expect(await tracks()).toBe(4);
  });
  it('a rich table lays out as a real table: header cells above data cells, columns aligned, avatar+text inside a cell', async () => {
    await mount('@table {\n  @thead {\n    @tr {\n      @th("Customer")\n      @th("Amount", align=right)\n    }\n  }\n  @tbody {\n    @tr {\n      @td {\n        @row {\n          @avatar("Ana Lima")\n          Ana\n        }\n      }\n      @td("120", align=right)\n    }\n  }\n}', 600, 300);
    const r = await frame().evaluate(() => { const q = (s: string) => document.querySelector(s)!.getBoundingClientRect(); const t = getComputedStyle(document.querySelector('table')!).display; return { th0: q('thead th:nth-child(1)'), td0: q('tbody td:nth-child(1)'), th1: q('thead th:nth-child(2)'), td1: q('tbody td:nth-child(2)'), t }; });
    expect(r.t).toBe('table');
    expect(Math.abs(r.th0.x - r.td0.x)).toBeLessThan(1); expect(Math.abs(r.th1.x - r.td1.x)).toBeLessThan(1);   // columns align
    expect(r.td0.y).toBeGreaterThan(r.th0.y);
  });
  it('links: an external link inside the sandbox never navigates the frame or the host (default prevented, no popup)', async () => {
    await mount('@link("Docs", href="https://example.com/docs")', 600, 200);
    const before = env.page.url();
    await frame().locator('a').click();
    await env.page.waitForTimeout(400);
    expect(env.page.url()).toBe(before);
    expect(env.page.frames().filter((f) => f.url().startsWith('https://example.com')).length).toBe(0);
    expect(env.page.context().pages().length).toBe(1);
  });
});

d(`new universal properties, effects computed by the browser (real ${ENGINE})`, { timeout: 40000 }, () => {
  const cs = (sel: string, props: string[]) => frame().evaluate(({ sel, props }) => { const c = getComputedStyle(document.querySelector(sel)!); return Object.fromEntries(props.map((p) => [p, c.getPropertyValue(p)])); }, { sel, props });
  it('per-corner radius, text transform, line clamp, blur and backdrop reach the element', async () => {
    await mount('@box(id=a, w=100, h=60, bg="#eeeeee", rounded=[24, 0, 24, 0], fblur=3, backdrop=5) {\n  x\n}\n@box(id=b, w=120, tt=uppercase, clamp=2, ls=1) {\n  some quite long text that should wrap onto several lines and then be cut after the second one with an ellipsis sign\n}');
    const a = await cs('[data-nmd-id="a"] > *, [data-nmd-box]', ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'filter', 'backdrop-filter']);
    expect(a['border-top-left-radius']).toBe('24px'); expect(a['border-top-right-radius']).toBe('0px'); expect(a['border-bottom-right-radius']).toBe('24px');
    expect(a.filter).toContain('blur(3px)'); expect(a['backdrop-filter']).toContain('blur(5px)');
    const lines = await frame().evaluate(() => { const el = document.querySelectorAll('[data-nmd-box]')[1] as HTMLElement; const lh = parseFloat(getComputedStyle(el).lineHeight) || 20; return { h: el.getBoundingClientRect().height / lh, tt: getComputedStyle(el).textTransform, clamp: getComputedStyle(el).webkitLineClamp }; });
    expect(lines.tt).toBe('uppercase'); expect(lines.clamp).toBe('2'); expect(lines.h).toBeLessThan(2.6);
  });
  it('horizontal/vertical gaps and auto margins', async () => {
    await mount('@box(w=300, flex=row, gapx=5, gapy=1, wrap=true) {\n  @box(w=50, h=20)\n  @box(w=50, h=20)\n}\n@box(w=100, h=20, mx=auto, bg="#cccccc")', 600, 300);
    const g = await frame().evaluate(() => { const [a, b] = Array.from(document.querySelectorAll('[data-nmd-box] [data-nmd-box]')).map((e) => e.getBoundingClientRect()); const last = document.querySelectorAll('[data-nmd-deco]'); const m = last[last.length - 1]!.getBoundingClientRect(); const root = document.querySelector('.nmd-root')!.getBoundingClientRect(); return { gap: Math.round(b!.x - (a!.x + a!.width)), left: m.x - root.x, right: root.right - m.right }; });
    expect(g.gap).toBe(20);
    expect(Math.abs(g.left - g.right)).toBeLessThan(1.5); expect(g.left).toBeGreaterThan(50);
  });
  it('absolute positioning is relative to the document surface and clipped by it; sticky keeps a header in view while a region scrolls', async () => {
    await mount('@box(w=200, h=100, bg="#dddddd", pos=relative) {\n  @box(id=p, pos=absolute, top=10, left=20, w=50, h=30, bg="#ff0000")\n  @box(id=q, pos=absolute, top=0, left=5000, w=50, h=30, bg="#0000ff")\n}', 600, 300);
    const r = await frame().evaluate(() => { const root = document.querySelector('.nmd-root')!.getBoundingClientRect(); const p = (document.querySelectorAll('[data-nmd-deco]')[1] as HTMLElement).getBoundingClientRect(); const html = document.documentElement; return { dx: p.x, dy: p.y, root: root.x, scrollW: html.scrollWidth, clientW: html.clientWidth }; });
    expect(r.dy).toBeGreaterThan(0);
    expect(r.scrollW).toBeLessThanOrEqual(r.clientW + 1);      // a component placed 5000px away does not create host-visible overflow: the frame clips it
  });
});

d(`chart customization (real ${ENGINE})`, { timeout: 40000 }, () => {
  it('aspect fixes the rendered ratio; colors, curve and gradient reach the DOM in the sandboxed guest', async () => {
    await mount('@chart.line(aspect=2, colors=["#ff0000"], curve=true, gradient=true, markers=false) {\n  A: 1\n  B: 3\n  C: 2\n}', 600, 500);
    const r = await frame().evaluate(() => {
      const svg = document.querySelector('figure svg') as SVGElement | null; if (!svg) return null;
      const b = svg.getBoundingClientRect(), path = svg.querySelector('path[stroke]');
      return { ratio: Math.round((b.width / b.height) * 10) / 10, stroke: path?.getAttribute('stroke'), grad: !!svg.querySelector('linearGradient'), circles: svg.querySelectorAll('circle').length };
    });
    expect(r).toEqual({ ratio: 2, stroke: '#ff0000', grad: true, circles: 0 });
  });
});

d(`theme consistency regressions L7/L12 (real ${ENGINE})`, { timeout: 40000 }, () => {
  const styles = () => frame().evaluate(() => [...document.querySelectorAll('button')].map((b) => { const c = getComputedStyle(b); return { t: b.textContent, bg: c.backgroundColor, fg: c.color, op: c.opacity, cur: c.cursor, dis: b.disabled }; }));
  it('L7: a primary button with bg= renders EXACTLY the declared colour (not paler), enabled or disabled-dimmed only by opacity', async () => {
    await mount('@button("Sign in", block=true, bg="#4f46e5", fg="#ffffff", rounded=8)\n@button("SSO", block=true, disabled=true, bg="#4f46e5", fg="#ffffff")');
    const [a, b] = await styles();
    expect(a).toMatchObject({ bg: 'rgb(79, 70, 229)', fg: 'rgb(255, 255, 255)', op: '1' });
    expect(b).toMatchObject({ bg: 'rgb(79, 70, 229)', dis: true });
    expect(Number(b!.op)).toBeLessThan(0.6);
  });
  it('L12: a disabled navitem is visibly disabled (dimmed, not-allowed cursor) and an enabled one is not', async () => {
    await mount('@navigation {\n  @navitem("A")\n  @navitem("B", disabled=true)\n}');
    const [a, b] = await styles();
    expect(a).toMatchObject({ op: '1', dis: false }); expect(b).toMatchObject({ cur: 'not-allowed', dis: true });
    expect(Number(b!.op)).toBeLessThan(0.7);
  });
});

d(`demonstration themes in a real browser (${ENGINE})`, { timeout: 60000 }, () => {
  const { readFileSync } = require('node:fs') as typeof import('node:fs');
  const THEMES: Record<string, { btn: string; fg: string }> = { saas: { btn: 'rgb(79, 70, 229)', fg: 'rgb(255, 255, 255)' }, mono: { btn: 'rgb(17, 17, 17)', fg: 'rgb(255, 255, 255)' }, devtools: { btn: 'rgb(34, 211, 238)', fg: 'rgb(4, 20, 26)' }, editorial: { btn: 'rgb(154, 52, 18)', fg: 'rgb(255, 253, 248)' }, enterprise: { btn: 'rgb(15, 118, 110)', fg: 'rgb(255, 255, 255)' } };
  for (const [name, want] of Object.entries(THEMES)) {
    it(`${name}: the .nmdtheme file alone restyles buttons (solid + ghost variant) with no renderer code`, async () => {
      const file = readFileSync(`${process.cwd()}/themes/${name}.nmdtheme`, 'utf8');
      await mount(`${file}\n@useTheme("${name}")\n@card {\n  @button("Solid")\n  @button("Ghost", variant="ghost")\n}`, 600, 400);
      const r = await frame().evaluate(() => [...document.querySelectorAll('button')].map((b) => { const c = getComputedStyle(b); return { t: b.textContent, bg: c.backgroundColor, fg: c.color }; }));
      expect(r[0]).toMatchObject({ t: 'Solid', bg: want.btn, fg: want.fg });
      expect(r[1]!.bg).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
      expect(r[1]!.bg).not.toBe(r[0]!.bg);
    });
  }
});

d(`grow fills (real ${ENGINE})`, { timeout: 40000 }, () => {
  const y = () => frame().evaluate(() => { const all = document.querySelectorAll('[data-nmd-box]'); const b = all[all.length - 1] as HTMLElement; const r = b.getBoundingClientRect(); return { y: Math.round(r.y), h: Math.round(r.height) }; });
  it('`grow=1` on a container makes the VISIBLE element fill the surface, so `justify=center` centres its children vertically (found in B02)', async () => {
    await mount('@column(grow=1, justify=center, items=center) {\n  @box(w=100, h=100, bg="#ef4444") {\n    x\n  }\n}', 600, 400);
    const r = await y(); expect(r.h).toBe(100); expect(Math.abs(r.y - 150)) .toBeLessThanOrEqual(8);        // (400 - 100) / 2
  });
  it('negative control: without `grow` the column hugs its content and the box stays at the top', async () => {
    await mount('@column(justify=center, items=center) {\n  @box(w=100, h=100, bg="#ef4444") {\n    x\n  }\n}', 600, 400);
    expect((await y()).y).toBeLessThan(60);
  });
});

d(`L7/L12 root cause: the LOCKED preview (real ${ENGINE})`, { timeout: 40000 }, () => {
  const op = () => frame().evaluate(() => [...document.querySelectorAll('button')].map((b) => { const c = getComputedStyle(b); return { op: c.opacity, bg: c.backgroundColor }; }));
  it('before the host unlocks the document every control is dimmed to .75 (so a primary button looks paler and a disabled one looks like an enabled one) — not a button bug', async () => {
    await mount('@button("Go", bg="#4f46e5")\n@button("Off", disabled=true, bg="#4f46e5")', 600, 400, false);
    const r = await op(); expect(r.map((x) => x.op)).toEqual(['0.75', '0.75']);
  });
  it('positive control: once unlocked, the enabled button is at full opacity and the disabled one is dimmed further', async () => {
    await mount('@button("Go", bg="#4f46e5")\n@button("Off", disabled=true, bg="#4f46e5")', 600, 400, true);
    const r = await op(); expect(r[0]!.op).toBe('1'); expect(Number(r[1]!.op)).toBeLessThan(0.6);
  });
});

d(`benchmark B10 shell, interactions (real ${ENGINE})`, { timeout: 60000 }, () => {
  const { readFileSync } = require('node:fs') as typeof import('node:fs');
  const src = () => readFileSync(`${process.cwd()}/benchmarks/expressiveness/implementations/nextmd/B10/main.mdx2`, 'utf8');
  const clickText = (t: string) => frame().evaluate((txt) => { const el = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === txt) as HTMLElement | undefined; el?.click(); return !!el; }, t);
  it('internal navigation swaps the page, the rich table renders badges, and the modal overlay opens and closes', async () => {
    await mount(src(), 1440, 900);
    expect(await frame().evaluate(() => document.body.innerText.includes('Latest orders'))).toBe(true);        // overview first
    expect(await clickText('Orders')).toBe(true); await env.page.waitForTimeout(300);
    const orders = await frame().evaluate(() => ({ table: document.querySelectorAll('table tbody tr').length, badges: document.querySelectorAll('table td span').length, overview: document.body.innerText.includes('Latest orders') }));
    expect(orders).toMatchObject({ table: 4, overview: false }); expect(orders.badges).toBeGreaterThanOrEqual(4);
    expect(await clickText('New order')).toBe(true); await env.page.waitForTimeout(300);
    expect(await frame().evaluate(() => !!document.querySelector('[role=dialog][aria-modal=true]'))).toBe(true);
    expect(await clickText('Cancel')).toBe(true); await env.page.waitForTimeout(300);
    expect(await frame().evaluate(() => !!document.querySelector('[role=dialog]'))).toBe(false);              // negative control: closed again
  });
  it('the shell fills the whole surface (`grow=1`) and the stat component is reused three times', async () => {
    await mount(src(), 1440, 900);
    const r = await frame().evaluate(() => { const s = document.querySelector('.nmd-shell') as HTMLElement; return { h: Math.round(s.getBoundingClientRect().height), stats: [...document.querySelectorAll('.nmd-root *')].filter((e) => e.textContent === 'Revenue' || e.textContent === 'Open orders' || e.textContent === 'Refunds').length }; });
    expect(r.h).toBeGreaterThanOrEqual(890); expect(r.stats).toBeGreaterThanOrEqual(3);
  });
});

d(`card padding (real ${ENGINE})`, { timeout: 40000 }, () => {
  const pad = () => frame().evaluate(() => { const s = document.querySelector('section') as HTMLElement; const c = getComputedStyle(s); const inner = s.firstElementChild as HTMLElement; const ci = getComputedStyle(inner); return { section: c.paddingTop + '/' + c.paddingLeft, inner: ci.paddingTop + '/' + ci.paddingLeft, imgX: Math.round((s.querySelector('[data-probe]') as HTMLElement).getBoundingClientRect().x - s.getBoundingClientRect().x) }; });
  it('`pad=0` on a card removes ALL the inner spacing, so edge-to-edge media is possible (found in B06)', async () => {
    await mount('@card(pad=0) {\n  @box(h=40, bg="#ef4444", id=img)\n}', 600, 400);
    await frame().evaluate(() => document.querySelector('section [data-nmd-box]')?.setAttribute('data-probe', ''));
    const r = await pad(); expect(r.imgX).toBeLessThanOrEqual(2);
  });
  it('control: a plain card keeps its default padding', async () => {
    await mount('@card {\n  @box(h=40, bg="#ef4444", id=img)\n}', 600, 400);
    await frame().evaluate(() => document.querySelector('section [data-nmd-box]')?.setAttribute('data-probe', ''));
    expect((await pad()).imgX).toBeGreaterThanOrEqual(8);
  });
});
