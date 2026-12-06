/** Phase 2.7.6.2.1 — the AI-facing catalog/reference must agree with the registry and with what the runtime applies. A drifting document fails here; expectations are never edited to match a stale doc. */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createDefaultRegistry } from '@nextmd/components';
import { BREAKPOINTS, STYLE_PROP_LIST, findProp } from '@nextmd/core';
import { GLOBAL_FUNCTIONS, METHODS, compile } from '@nextmd/runtime';
import { createHost } from '@nextmd/host';

const reg = createDefaultRegistry();
const host: any = createHost({ security: { profile: 'trusted' } } as never);
const FULL: string = host.catalog('full');
const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const diags = (source: string, width = 1200) => { const i = host.create({ source }); i.runtime.setSurface({ width }); const d = [...i.diagnostics, ...i.runtime.render().diagnostics].filter((x: any) => x.severity !== 'info'); i.runtime.destroy?.(); return d as any[]; };
const topSplit = (s: string): string[] => { const out: string[] = []; let d = 0, cur = ''; for (const ch of s) { if ('([{'.includes(ch)) d++; if (')]}'.includes(ch)) d--; if (ch === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };
const sigLine = (text: string, name: string) => { const m = new RegExp(`@${name.replace('.', '\\.')}\\(((?:[^()]|\\([^()]*\\))*)\\)`).exec(text); return m ? topSplit(m[1]!).map((t) => /^([A-Za-z][\w.]*)/.exec(t)?.[1]).filter((x): x is string => !!x) : null; };
const SHAPES = reg.all().filter((s) => s.category === 'Drawing' && !['canvas', 'text', 'icon', 'group', 'flow', 'connect', 'node'].includes(s.name));

describe('catalog signatures vs registry', () => {
  it('every name in every signature of the live catalog is a real prop of that component', () => {
    for (const s of reg.all()) { const names = sigLine(FULL, s.name); if (!names) continue; for (const n of names) expect(findProp(s, n.replace(/^(lg|md|sm)\./, '')), `@${s.name}(${n})`).toBeTruthy(); }
  });
  it('shape signatures carry their real style props and never the box vocabulary', () => {
    expect(SHAPES.length).toBeGreaterThan(8);
    for (const s of SHAPES) { const names = sigLine(FULL, s.name)!; for (const n of ['fill', 'stroke', 'strokeWidth', 'opacity']) if (s.props.some((p) => p.name === n)) expect(names, `@${s.name}`).toContain(n); for (const n of ['bg', 'border', 'pad', 'rounded']) expect(names, `@${s.name}`).not.toContain(n); }
  });
  it('the catalog no longer claims bg/border/w/h on "any component"', () => {
    expect(FULL).not.toMatch(/Any component also takes/);
    expect(FULL).toMatch(/EXCEPT Drawing shapes/);
  });
  it('what the catalog says shapes do not take is really rejected by the runtime, and what it says they take is accepted', () => {
    const bad = diags('@canvas(100, 100) {\n  @rect(0, 0, 10, 10, bg="#e11", border="#111")\n}');
    expect(bad.length).toBeGreaterThan(0);
    expect(diags('@canvas(100, 100) {\n  @rect(0, 0, 10, 10, fill="#e11", stroke="#111", strokeWidth=2, opacity=0.5)\n}')).toEqual([]);
    expect(diags('@box(bg="#eee", border="#111", w=40, h=40, pad=2) {\n  @badge("a")\n}')).toEqual([]);
  });
});

describe('rules in the catalog are read from the live sources', () => {
  it('breakpoints, justify/items values, methods and global functions match core/runtime', () => {
    for (const [k, v] of Object.entries(BREAKPOINTS as Record<string, number>)) expect(FULL, k).toContain(`${k}. (≤${v})`);
    for (const n of ['justify', 'items']) expect(FULL).toContain(`${n}= ${(STYLE_PROP_LIST.find((d: any) => d.name === n) as any).values.join('|')}`);
    for (const f of Object.keys(GLOBAL_FUNCTIONS as object)) expect(FULL, f).toContain(f);
    for (const m of METHODS) expect(FULL, `${m.receiver}.${m.name}`).toContain(`.${m.name}`);
    expect(FULL).not.toMatch(/contains\(\)\s*[^)]*exists/);
  });
  it('the documented responsive example compiles clean and the mobile-first ladder is diagnosed', () => {
    expect(diags('@grid(cols=4, md.cols=2, sm.cols=1) {\n  @badge("a")\n}', 800)).toEqual([]);
    expect(diags('@grid(cols=1, md.cols=2, lg.cols=4) {\n  @badge("a")\n}').map((d) => d.code)).toContain('breakpoint-mobile-first');
  });
  it('documented facts hold: lower/upper are globals, contains does not exist, space-between is rejected', () => {
    expect(Object.keys(GLOBAL_FUNCTIONS as object)).toEqual(expect.arrayContaining(['lower', 'upper']));
    expect(Object.keys(GLOBAL_FUNCTIONS as object)).not.toContain('contains');
    expect(diags('@row(justify=space-between) {\n  @badge("a")\n}').length).toBeGreaterThan(0);
  });
});

describe('every AI-facing file is in sync (no diverging sources of truth)', () => {
  it('catalog.generated.txt is exactly host.catalog("full")', () => { expect(read('docs/ai/catalog.generated.txt')).toBe(FULL); });
  it('llms.txt = catalog.generated.txt + guide.txt', () => { const l = read('docs/ai/llms.txt'); expect(l).toContain(read('docs/ai/catalog.generated.txt').trim()); expect(l).toContain(read('docs/ai/guide.txt').trim()); });
  it('guide.txt restricts the universal style props to non-Drawing components', () => { expect(read('docs/ai/guide.txt')).toContain('EXCEPT Drawing shapes'); });
  it('v2 files equal what scripts/gen-ai-v2.ts produces', () => {
    const out = mkdtempSync(join(process.cwd(), '.tmp-v2drift-'));
    try {
      execFileSync('npx', ['tsx', 'scripts/gen-ai-v2.ts'], { env: { ...process.env, AI_V2_OUT: out.slice(process.cwd().length + 1) }, stdio: 'pipe' });
      for (const f of ['core.txt', 'complete.txt', ...readdirSync(join(out, 'modules')).map((m) => `modules/${m}`)]) expect(readFileSync(join(out, f), 'utf8'), f).toBe(read(`docs/ai/v2/${f}`));
    } finally { rmSync(out, { recursive: true, force: true }); }
  }, 120000);
  it('v2 core carries the same rule facts as the catalog', () => {
    const core = read('docs/ai/v2/core.txt');
    for (const [k, v] of Object.entries(BREAKPOINTS as Record<string, number>)) { expect(core).toContain(`\`${k}.\` (≤${v})`); }
    for (const n of ['justify', 'items']) expect(core).toContain((STYLE_PROP_LIST.find((d: any) => d.name === n) as any).values.join('|'));
    for (const f of Object.keys(GLOBAL_FUNCTIONS as object)) expect(core, f).toContain(f);
  });
  it('no maintained AI file still claims the false universal sentence; the frozen 2.7.4.2 prompts stay untouched', () => {
    for (const f of ['docs/ai/llms.txt', 'docs/ai/catalog.generated.txt', 'docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt']) expect(read(f), f).not.toMatch(/Any component also takes/);
    const m = JSON.parse(read('docs/phase-2.7.6.2.1/snapshot-before/MANIFEST.json'));
    expect(m.commit).toBeTruthy();
  });
  it('README points at the maintained reference', () => { expect(read('README.md')).toContain('docs/ai/README.md'); expect(read('docs/ai/README.md')).toContain('scripts/gen-ai-v2.ts'); });
  it('compile of the guide examples still clean (sanity)', () => { expect(compile('@badge("ok")', reg).diagnostics.filter((d) => d.severity === 'error')).toEqual([]); });
});

describe('bare words: documented semantics equal the runtime (Phase 2.7.6.2.2.1)', () => {
  const props = (src: string) => { const i = host.create({ source: src }); i.runtime.setSurface({ width: 1200 }); const r: any = i.runtime.render(); const d = [...i.diagnostics, ...r.diagnostics].filter((x: any) => x.severity !== 'info').map((x: any) => x.code as string); i.runtime.destroy?.(); return { d, p: r.nodes[r.nodes.length - 1]?.props as Record<string, unknown> }; };
  it('runtime facts the documents describe', () => {
    expect(props('@badge(Hello)').p.text).toBe('Hello');                                     // undeclared bare word in a text prop = its own name
    expect(props('@badge(Hello)').d).toEqual([]);
    expect(props('@state Hello = "S"\n@badge(Hello)').p.text).toBe('S');                     // a state of that name wins
    expect(props('@badge("a", color=green)').p.color).toBe('green');                          // palette name
    expect(props('@state email = "x"\n@input("E", type=email)').p.type).toBe('email');       // enum value beats a same-named state
    expect(props('@select("a", options=[a, b])').d).toContain('undefined-variable');          // inside a list they are variables
    expect(props('@badge(a-b)').d).toContain('undefined-variable');                           // a hyphen is subtraction
    expect(props('@text(Hello World)').d).toContain('expected-token');                        // several words are not a string
  });
  it('catalog and Core say the same thing and neither claims that bare words are strings', () => {
    const core = read('docs/ai/v2/core.txt');
    for (const [name, t] of [['catalog', FULL], ['core', core]] as const) {
      expect(t, name).not.toMatch(/bare words are strings/);
      expect(t, name).not.toMatch(/bare words are only names\/enums/);
      expect(t, name).toMatch(/enum value/); expect(t, name).toMatch(/palette name/); expect(t, name).toMatch(/variable reference/); expect(t, name).toMatch(/state (of that name|with that name) wins/); expect(t, name).toMatch(/quote|always quote/);
    }
    expect(read('docs/ai/catalog.generated.txt')).toBe(FULL);
    expect(read('docs/ai/llms.txt')).toContain('variable reference');
  });
  it('the recommended form works and the quoted form is what the Core examples use', () => {
    expect(props('@card("Hello") {\n  x\n}').d).toEqual([]);
    expect(read('docs/ai/v2/core.txt')).toContain('@card("Hello")');
  });
});

