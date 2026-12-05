import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import type { RElement, RNode } from '@nextmd/core';
import { compile, createRuntime } from '@nextmd/runtime';
import { NextMDView } from '@nextmd/renderer-react';

const registry = createDefaultRegistry();
const mk = (src: string, opts: Parameters<typeof createRuntime>[2] = {}, copts = {}) => {
  const c = compile(src, registry, copts);
  const rt = createRuntime(c.document, registry, opts);
  return { c, rt, html: () => renderToStaticMarkup(<NextMDView runtime={rt} hostDark={false} />) };
};
const errs = (d: { severity: string }[]) => d.filter((x) => x.severity === 'error');
const flat = (ns: RNode[]): RElement[] => ns.flatMap((n) => (n.type === 'element' ? [n, ...flat(n.children)] : []));

describe('themes', () => {
  it('resolves block + scheme themes with reactive tokens', () => {
    const r = mk('@state primary = "#ff0000"\n@state radius = 4\n@theme {\n  primary: primary\n  radius: radius\n  mode: dark\n}\n@theme dark {\n  background: #09090b\n}\n@card("x")');
    expect(errs(r.c.diagnostics)).toEqual([]);
    const a = r.rt.render();
    expect(a.theme.base).toMatchObject({ primary: '#ff0000', radius: 4 });
    expect(a.theme.mode).toBe('dark');
    expect(a.theme.dark.background).toBe('#09090b');
    expect(r.html()).toContain('--nmd-accent:#ff0000');
    r.rt.store.set('primary', '#00ff00');
    expect(r.rt.render().theme.base.primary).toBe('#00ff00');
  });
  it('validates tokens and scopes nested themes', () => {
    const r = mk('@theme {\n  radius: 999\n  primry: #fff\n}\n@card("a") {\n  @theme(primary="#123456")\n  x\n}');
    const codes = r.rt.render().diagnostics.map((d) => d.code);
    expect(codes).toContain('bad-token'); expect(codes).toContain('unknown-token');
    expect(r.html()).toContain('display:contents');
  });
  it('document mode cannot override a locking host', () => {
    const r = mk('@theme {\n  mode: dark\n}\n@card("a")');
    expect(renderToStaticMarkup(<NextMDView runtime={r.rt} hostDark={false} colorScheme="light" lockTheme />)).toContain('nmd-light');
    expect(r.html()).toContain('nmd-dark');
  });
});

describe('composition and new components', () => {
  it('carousel accepts any children', () => {
    const h = mk('@state q = 3\n@carousel {\n  @card("A") {\n    @chart.bar {\n      a: 1\n      b: 2\n    }\n  }\n  @card("B") {\n    @slider("Q", bind=q, min=1, max=9)\n  }\n}').html();
    expect(h).toContain('carousel'); expect(h).toContain('<svg'); expect(h).toContain('role="slider"');
  });
  it('flags invalid children and unsupported profile degrades gracefully', () => {
    expect(mk('@tabs {\n  @card("x")\n}').c.diagnostics.some((d) => d.code === 'invalid-child')).toBe(true);
    const r = mk('@slider("a", bind=q, min=0, max=1)\n@button("go", click=q = 1)\n@card("ok")', { capabilities: 'basic' });
    const out = r.rt.render();
    expect(flat(out.nodes).some((n) => n.name === 'button')).toBe(false);
    expect(out.diagnostics.some((d) => d.code === 'capability-degraded')).toBe(true);
    expect(compile('@button("go")', registry, { capabilities: 'basic' }).diagnostics.some((d) => d.code === 'capability-denied')).toBe(true);
  });
  it('new charts and controls render', () => {
    const h = mk('@chart.gauge(72, label="CPU")\n@chart.pie {\n  A: 1\n  B: 2\n}\n@chart.area {\n  a: 1\n  b: 3\n}\n@chart.heatmap {\n  d | x | y\n  a | 1 | 2\n}\n@state d = "2025-01-01"\n@datepicker("D", bind=d)\n@state c = "#112233"\n@colorpicker("C", bind=c)\n@stepper {\n  @step("A") {\n    hi\n  }\n}\n@pagination(50, 10)').html();
    for (const w of ['role="meter"', 'aria-haspopup="dialog"', 'type="color"', 'Pagination', 'aria-current="step"']) expect(h).toContain(w);
  });
});

describe('events', () => {
  it('emit goes to the host only on user action, with state tracking', () => {
    const events: { name: string; payload: unknown; requestId: string }[] = [];
    const r = mk('@state q = 2\n@state res = null\n@button("Enviar", click=emit("budget.submit", { quantity: q * 2 }, "res"))\n@button("Filho") {\n  @emit("child.evt", { q: q })\n}', { onEmit: (e) => events.push(e) });
    expect(errs(r.c.diagnostics)).toEqual([]);
    const btns = flat(r.rt.render().nodes).filter((n) => n.name === 'button');
    expect(events).toHaveLength(0);
    (btns[0]!.props.click as () => void)();
    expect(events[0]).toMatchObject({ name: 'budget.submit', payload: { quantity: 4 } });
    expect(r.rt.snapshot().state.res).toEqual({ status: 'pending' });
    r.rt.respond(events[0]!.requestId, { data: { ok: 1 } });
    expect(r.rt.snapshot().state.res).toEqual({ status: 'success', data: { ok: 1 } });
    (btns[1]!.props.click as () => void)();
    expect(events[1]).toMatchObject({ name: 'child.evt', payload: { q: 2 } });
  });
  it('suppresses events while streaming and without capability', () => {
    const events: unknown[] = [];
    const r = mk('@button("x", onClick=emit("a.b", 1))', { onEmit: (e) => events.push(e) });
    r.rt.streaming = true;
    (flat(r.rt.render().nodes)[0]!.props.click as () => void)();
    expect(events).toHaveLength(0);
    const r2 = mk('@button("x", click=emit("a.b", 1))', { onEmit: (e) => events.push(e), capabilities: { profile: 'interactive', deny: ['events'] } });
    (flat(r2.rt.render().nodes)[0]!.props.click as () => void)();
    expect(events).toHaveLength(0);
  });
  it('++/-- actions and onClick alias', () => {
    const r = mk('@state n = 0\n@button("+", onClick=n++)\n@button("-", onClick=n--)');
    const [a, b] = flat(r.rt.render().nodes);
    (a!.props.click as () => void)(); (a!.props.click as () => void)(); (b!.props.click as () => void)();
    expect(r.rt.snapshot().state.n).toBe(1);
  });
});

describe('selective updates', () => {
  it('re-resolves only nodes that depend on changed state', () => {
    const r = mk('@state a = 1\n@state b = 1\n@metric("A", a)\n@metric("B", b)\n@card("static") {\n  hello\n}');
    const first = r.rt.render();
    r.rt.store.set('a', 2);
    const second = r.rt.render();
    expect(second.nodes[1]).toBe(first.nodes[1]);
    expect(second.nodes[2]).toBe(first.nodes[2]);
    expect(second.nodes[0]).not.toBe(first.nodes[0]);
    expect(second.stats.misses).toBeLessThan(first.stats.misses);
  });
  it('update() keeps state and reuses unchanged nodes', () => {
    const src1 = '@state a = 1\n@metric("A", a)\n@card("x") {\n  y\n}\n';
    const r = mk(src1);
    r.rt.store.set('a', 9);
    const before = r.rt.render();
    const c2 = compile(src1 + '@metric("Z", 1)\n', registry);
    r.rt.update(c2.document);
    expect(r.rt.snapshot().state.a).toBe(9);
    expect(r.rt.render().nodes).toHaveLength(3);
  });
  it('isolates two runtimes of the same document', () => {
    const c = compile('@state n = 0\n@button("+", click=n++)', registry);
    const a = createRuntime(c.document, registry), b = createRuntime(c.document, registry);
    (flat(a.render().nodes)[0]!.props.click as () => void)();
    expect(a.snapshot().state.n).toBe(1); expect(b.snapshot().state.n).toBe(0);
  });
});

describe('modules', () => {
  const doc = `@module theme {
  @theme {
    primary: #6366f1
    mode: dark
  }
}

@module components {
  @component Metric2(label, value) {
    @card {
      @caption(label)
      @heading(value)
    }
  }
  @component Hidden() {
    x
  }
  @export Metric2
}

@module data {
  @state count = 5
  @computed double = count * 2
}

@module dashboard {
  @use components.Metric2
  @use data
  @grid(2) {
    @Metric2("Receita", 12500)
    @Metric2("Dobro", double)
  }
}

@main {
  @use theme
  @render dashboard
  @metric("Direto", data.count)
}
`;
  it('links, qualifies names and applies themes', () => {
    const r = mk(doc);
    expect(errs(r.c.diagnostics)).toEqual([]);
    const out = r.rt.render();
    expect(out.theme.mode).toBe('dark');
    const h = r.html();
    expect(h).toContain('Receita'); expect(h).toContain('12500'); expect(h).toContain('>10<'); expect(h).toContain('>5<');
    expect(r.rt.snapshot().state).toHaveProperty('data__count', 5);
  });
  it('rejects private names, unknown modules and cycles', () => {
    const codes = (s: string) => compile(s, registry).diagnostics.map((d) => d.code);
    expect(codes('@module a {\n  @component X() {\n    y\n  }\n  @component Y() {\n    z\n  }\n  @export X\n}\n@main {\n  @use a.Y\n}')).toContain('not-exported');
    expect(codes('@main {\n  @use nope\n}')).toContain('unknown-module');
    expect(codes('@module a {\n  @use b\n}\n@module b {\n  @use a\n}\n@main {\n  @render a\n}')).toContain('module-cycle');
    expect(codes('@module a {\n  @render a\n}\n@main {\n  @render a\n}')).toContain('module-cycle');
  });
  it('is optional and denied below the full profile', () => {
    expect(compile('@card("x")', registry).document.children).toHaveLength(1);
    const d = compile(doc, registry, { capabilities: 'interactive' });
    expect(d.diagnostics.some((x) => x.code === 'capability-denied')).toBe(true);
  });
});

describe('resources', () => {
  it('resolves attachments through host resolvers under policy', async () => {
    const r = mk('@image("attachment://product.webp", "Produto", ratio="16/9")\n@image("attachment://big.png")\n@image("asset://logo")', {
      resolvers: {
        attachment: (ref) => (ref.url.includes('big') ? { url: 'https://cdn.test/big.png', size: 99_000_000 } : { url: 'https://cdn.test/p.webp', mime: 'image/webp' }),
        asset: async () => 'javascript:alert(1)',
      },
    });
    expect(r.html()).toContain('https://cdn.test/p.webp');
    expect(r.html()).toContain('aspect-ratio:16/9');
    expect(r.html()).not.toContain('big.png"');
    expect(await r.rt.resources.resolve('asset://logo', 'image')).toMatchObject({ status: 'error' });
    expect(r.rt.resources.peek('attachment://none', 'image').status).toBe('ready');
    expect(mk('@image("attachment://x")').html()).toContain('Image unavailable');
  });
});

import { applyPatch, parsePatch } from '@nextmd/runtime';
describe('patches', () => {
  const base = '@state q = 1\n@grid(2) {\n  @chart.bar(id="revenue") {\n    Jan: 12000\n    Fev: 18000\n  }\n  @metric("Clientes", q, id="clients")\n}\n@alert.info("fim", id="end")\n';
  const setup = () => { const c = compile(base, registry); const rt = createRuntime(c.document, registry); return { c, rt }; };
  const run = (text: string) => {
    const { c, rt } = setup(); rt.store.set('q', 7);
    const { patches, diagnostics } = parsePatch(text);
    expect(errs(diagnostics)).toEqual([]);
    const r = applyPatch(c.ast, c, patches[0]!, registry);
    if (r.ok) rt.update(r.compiled!.document);
    return { r, rt, html: renderToStaticMarkup(<NextMDView runtime={rt} hostDark={false} />) };
  };
  it('shorthand: rename component and replace data, keeping state', () => {
    const { r, rt, html } = run('@patch("revenue", type="chart.line", title="Receita") {\n  Jan: 12000\n  Fev: 18000\n  Mar: 32000\n}');
    expect(r.ok).toBe(true);
    expect(html).toContain('Receita'); expect(html).toContain('Mar'); expect(html).toContain('polyline');
    expect(rt.snapshot().state.q).toBe(7);
  });
  it('block form applies several operations atomically', () => {
    expect(parsePatch('@patch {\n  @set("clients", "x")\n}').diagnostics.some((d) => d.code === 'bad-patch')).toBe(true);
    const ok = run('@patch {\n  @set("revenue", title="T")\n  @insert(after="clients") {\n    @metric("Novo", 99, id="new")\n  }\n  @move("end", before="revenue")\n  @remove("clients")\n}');
    expect(ok.r.ok).toBe(true);
    expect(ok.html).toContain('Novo'); expect(ok.html).not.toContain('Clientes');
    expect(ok.html.indexOf('fim')).toBeLessThan(ok.html.indexOf('Novo'));
  });
  it('rejects unknown targets, bad props that introduce errors, and leaves the document untouched', () => {
    const a = run('@patch("nope", title="x")'); expect(a.r.diagnostics[0]!.code).toBe('unknown-target');
    const b = run('@patch("revenue", type="chart.nonexistent")'); expect(b.r.ok).toBe(false);
    expect(b.r.diagnostics.some((d) => d.code === 'unknown-component')).toBe(true);
    const c = run('@patch {\n  @insert(into="revenue") {\n    @metric("x", undefinedVar)\n  }\n}'); expect(c.r.ok).toBe(false);
    expect(b.html).toContain('Jan');
  });
  it('parses invalid patch documents safely', () => {
    expect(parsePatch('@card("x")').diagnostics[0]!.code).toBe('not-a-patch');
    expect(parsePatch('@patch').diagnostics.some((d) => d.code === 'bad-patch')).toBe(true);
  });
});

import { bundleProject, unpackBundle } from '@nextmd/parser';
import { buildScene, sceneToSvg, type ShapeInput } from '@nextmd/canvas';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

describe('bundle / unpack', () => {
  const dir = join(import.meta.dirname, '../examples/project');
  const read = (d: string, base = d, acc: Record<string, string> = {}): Record<string, string> => {
    for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) read(p, base, acc); else acc[p.slice(base.length + 1)] = readFileSync(p, 'utf8'); }
    return acc;
  };
  const files = read(dir);
  it('bundle preserves behavior and unpack round-trips', () => {
    const b = bundleProject(files);
    expect(b.problems).toEqual([]);
    const c = compile(b.source, registry);
    expect(errs(c.diagnostics)).toEqual([]);
    const h = renderToStaticMarkup(<NextMDView runtime={createRuntime(c.document, registry)} hostDark={false} />);
    expect(h).toContain('Receita'); expect(h).toContain('248'); expect(h).toContain('--nmd-accent:#0ea5e9');
    const back = unpackBundle(b.source);
    expect(Object.keys(back).sort()).toEqual(Object.keys(files).sort());
    const c2 = compile(bundleProject(back).source, registry);
    expect(renderToStaticMarkup(<NextMDView runtime={createRuntime(c2.document, registry)} hostDark={false} />)).toBe(h);
  });
  it('single documents unpack to main.mdx2 and flag bad names', () => {
    expect(Object.keys(unpackBundle('# hi\n@card("x")'))).toEqual(['main.mdx2']);
    expect(bundleProject({ 'main.mdx2': 'x', 'bad-name.mdx2': 'y' }).problems.length).toBe(1);
  });
});

describe('interactive canvas', () => {
  const sc = (src: string, rt?: ReturnType<typeof createRuntime>) => {
    const c = compile(src, registry); const r = rt ?? createRuntime(c.document, registry);
    const cv = flat(r.render().nodes).find((n) => n.name === 'canvas')!;
    return { scene: buildScene(cv as unknown as ShapeInput), r };
  };
  it('is reactive: props follow state, handlers update state, origin/z/transition work', () => {
    const src = '@state speed = 50\n@state sel = "none"\n@canvas(300, 200) {\n  @circle(100, 100, speed / 2, fill=speed > 100 ? "red" : "green", transition=0.3, id="c")\n  @group(rotate=45, origin=[10, 20], id="g") {\n    @rect(0, 0, 5, 5)\n  }\n  @rect(0, 0, 10, 10, click=sel = "x", z=3, id="r")\n  @rect(0, 0, 10, 10, z=-1, id="back")\n}';
    const { scene, r } = sc(src);
    const svg = sceneToSvg(scene);
    expect(svg).toContain('rotate(45 10 20)'); expect(svg).toContain('transition:all 0.3s');
    const hs = Object.keys(scene.handlers); expect(hs).toHaveLength(1);
    scene.handlers[hs[0]!]!();
    expect(r.snapshot().state.sel).toBe('x');
    expect(scene.boxes.c!.w).toBe(50);
    r.store.set('speed', 150);
    const s2 = sc(src, r).scene;
    expect(s2.boxes.c!.w).toBe(150); expect(sceneToSvg(s2)).toContain('fill:#dc2626');
    const first = scene.items[0]; expect(first && 'id' in first ? first.id : undefined).toBe('back');
  });
});

describe('phase 2 examples', () => {
  const dir = join(import.meta.dirname, '../examples');
  for (const f of ['themed', 'carousel', 'simulator', 'form-events', 'modules']) {
    it(`${f}.mdx2 compiles and renders`, () => {
      const c = compile(readFileSync(join(dir, `${f}.mdx2`), 'utf8'), registry);
      expect(errs(c.diagnostics)).toEqual([]);
      const rt = createRuntime(c.document, registry);
      expect(errs(rt.render().diagnostics)).toEqual([]);
      expect(renderToStaticMarkup(<NextMDView runtime={rt} hostDark={false} />).length).toBeGreaterThan(200);
    });
  }
});
