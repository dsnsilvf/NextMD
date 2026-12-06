/** Phase 2.7.6.3.1 — generated documentation never drifts, and no CURRENT documentation surface contradicts the runtime on bare words.
 *  (Frozen prompts / historical phase folders are deliberately excluded: they are baselines.) */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHost } from '@nextmd/host';

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

describe('generated reference docs equal what their generators produce', () => {
  it('docs/components.md and docs/functions.md (scripts/gen-docs.ts)', () => {
    const out = mkdtempSync(join(process.cwd(), '.tmp-docsdrift-'));
    try {
      execFileSync('npx', ['tsx', 'scripts/gen-docs.ts'], { env: { ...process.env, DOCS_OUT: out.slice(process.cwd().length + 1) }, stdio: 'pipe' });
      for (const f of ['components.md', 'functions.md']) expect(readFileSync(join(out, f), 'utf8'), `${f} is stale: run npm run docs`).toBe(read(`docs/${f}`));
    } finally { rmSync(out, { recursive: true, force: true }); }
  }, 120000);
  it('the registry docs of @form say the default labels are Portuguese (the 2.7.6.2.5 wording reaches components.md)', () => {
    expect(read('docs/components.md')).toMatch(/Submit button label \(default is Portuguese/);
  });
});

const CURRENT = (() => {
  const files = ['README.md', 'docs/spec.md', 'docs/decisions.md', 'docs/components.md', 'docs/functions.md'];
  const walk = (d: string) => { for (const n of readdirSync(new URL(`../${d}`, import.meta.url))) { const p = `${d}/${n}`; if (statSync(new URL(`../${p}`, import.meta.url)).isDirectory()) walk(p); else if (/\.(txt|md|mdx2)$/.test(n)) files.push(p); } };
  walk('docs/ai');
  return files;
})();

describe('bare-word semantics: every current documentation surface agrees with the runtime', () => {
  it('no current document claims that bare words are (simply) strings or "only names/enums"', () => {
    const bad = [/bare words? (are|is) (always |simply )?(a )?strings?/i, /bare words are only names\/enums/i, /unquoted (words?|identifiers?) (are|is) (a )?strings?/i];
    const hits: string[] = [];
    for (const f of CURRENT) { const t = read(f); for (const re of bad) if (re.test(t)) hits.push(`${f}: ${re}`); }
    expect(hits).toEqual([]);
  });
  it('every surface that states the rule states the same facts (enum/palette · variable reference · state wins · quote)', () => {
    const rule = CURRENT.filter((f) => /docs\/ai\/(llms|catalog\.generated|v2\/core|v2\/complete)\.txt$/.test(f));
    expect(rule).toHaveLength(4);
    for (const f of rule) { const t = read(f); for (const re of [/enum value/, /palette name/, /variable reference/, /state (of that name|with that name) wins/, /quote/]) expect(t, `${f} ${re}`).toMatch(re); }
  });
  it('docs/spec.md: text-like props take an unknown identifier as its own name, enums take declared values or a state reference', () => {
    const spec = read('docs/spec.md'); const i = spec.indexOf('**Bare words**'); const para = spec.slice(i, spec.indexOf('**State**', i));
    expect(para).toMatch(/`string`, `color` or `url`/); expect(para).not.toMatch(/`string`, `color`, `enum` or `url`/);
    expect(para).toMatch(/state of that name wins/); expect(para).toMatch(/`enum` property a declared value is always that literal/); expect(para).toMatch(/reference to state/);
  });
  it('...and those sentences are TRUE of the runtime', () => {
    const h: any = createHost({ security: { profile: 'trusted' } } as never);
    const run = (src: string) => { const i = h.create({ source: src }); i.runtime.setSurface({ width: 1200 }); const r: any = i.runtime.render(); const node = (function f(ns: any[]): any { for (const n of ns) { if (n.type === 'element' && n.name !== 'root') return n; const c = n.children && f(n.children); if (c) return c; } })(r.nodes); return { p: node?.props ?? {}, d: [...i.diagnostics, ...r.diagnostics].filter((x: any) => x.severity !== 'info').map((x: any) => x.code) }; };
    expect(run('@badge(Hello)').p.text).toBe('Hello');                                         // text prop: its own name
    expect(run('@state Hello = "S"\n@badge(Hello)').p.text).toBe('S');                          // a state of that name wins
    expect(run('@badge("a", color=green)').p.color).toBe('green');                              // palette name
    expect(run('@state email = "x"\n@input("E", type=email)').p.type).toBe('email');            // enum: declared value beats a state
    expect(run('@input("E", type=foo)').d).toContain('invalid-value');                          // enum: any other identifier is not a string
  });
});
