/** Phase 2.7.5 (E) — the optimized AI authoring reference, GENERATED from the registry, the style schema, the breakpoint table and the method allowlist.
 *  Only the rule sentences below are hand-written; every name, enum value, alias, breakpoint and method comes from the live source of truth, and every
 *  example is compiled by tests/ai-reference.test.ts. `npx tsx scripts/gen-ai-reference.ts` rewrites docs/phase-2.7.5/generated/. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createDefaultRegistry } from '@nextmd/components';
import { exampleOf } from '@nextmd/components/examples';
import { BREAKPOINTS, STYLE_PROP_LIST, propIndex, type ComponentSpec, type PropSpec } from '@nextmd/core';
import { CHART_INAPPLICABLE, METHODS } from '@nextmd/runtime';
import { countTokens } from '@nextmd/tokens';

const reg = createDefaultRegistry();
const FIXTURES = ['f01-layout', 'f04-form', 'f07-canvas', 'f08-responsive', 'f09-components'];
const fixture = (n: string) => readFileSync(new URL(`../experiments/authoring-profiles/fixtures/${n}.mdx2`, import.meta.url), 'utf8').trimEnd();
const SKIP_NAMED = new Set(['id', 'class']);

const pname = (p: PropSpec) => p.name;
function signature(s: ComponentSpec): string {
  const ix = propIndex(s), ignored: readonly string[] = CHART_INAPPLICABLE[s.name] ?? [];   // shared chart options this kind does not draw are never advertised
  const pos = ix.positional.filter((p) => !p.universal && !ignored.includes(p.name)).map((p) => (p.required ? pname(p) : `${pname(p)}?`));
  const named = ix.own.filter((p) => p.positional === false && !SKIP_NAMED.has(p.name) && !ignored.includes(p.name) && p.type !== 'action' && p.type !== 'bind').map((p) => (p.type === 'enum' && p.values!.length <= 6 ? `${p.name}=${p.values!.join('|')}` : `${p.name}=`));
  const act = ix.own.filter((p) => (p.type === 'action' || p.type === 'bind') && !ignored.includes(p.name)).map((p) => `${p.name}=`);
  return `@${s.name}${s.scope ? '(canvas)' : ''}(${[...pos, ...named, ...act].join(', ')})${s.body && s.body !== 'none' && s.body !== 'nodes' ? ` {${s.body}}` : ''}`;
}

export function exampleList(): { source: string; label: string }[] {
  const out: { source: string; label: string }[] = [];
  for (const n of FIXTURES) out.push({ label: `fixture:${n}`, source: fixture(n) });
  return out;
}

export function renderAiReference(): string {
  const L: string[] = [];
  L.push('# NextMD authoring reference (generated from the registry)');
  L.push('Output ONE .mdx2 document: Markdown + `@components`. Children go in `{ … }` opening on the SAME line; leaf components take no block. `//` starts a comment. Indentation is cosmetic.');
  L.push('## Rules');
  L.push('- Notation: a backticked snippet is real syntax (it assumes the state/components it names) unless it is a SHAPE (a lone `@name`, a header without its block, `args`/`…` placeholders); adapt shapes, never copy them.');
  L.push('- Values are read by the property type. Write numbers, `true`/`false`, enum words and palette names bare (`gap=4`, `visible=false`, `justify=between`, `color=green`); quote strings and hex colours (`"#e11"`). A quoted number/boolean still works but warns (`quoted-scalar`).');
  L.push('- Text never shares a line with `{` or with another component. Put text on its own line inside the block.');
  L.push('- `{{ expr }}` interpolates ONLY in Markdown lines. String arguments are not interpolated: `@badge("Items: " + n)`.');
  L.push('- `@state n = 0` · `@computed t = a * b` · `@if c { @badge("a") } @else { @badge("b") }` · `@for i, x in list key=x.id { @badge(x.name) }` · `@component Name(a, n: number = 1, v: binding) { @slot }`; bind=stateName; click=n += 1.');
  L.push(`- Responsive is max-width (desktop-first): the unprefixed value is the WIDEST layout; ${Object.entries(BREAKPOINTS).sort((a, b) => b[1] - a[1]).map(([k, v]) => `\`${k}.\` (≤${v})`).join(' ')} override it on narrower screens: \`@grid(cols=4, md.cols=2, sm.cols=1)\`. Never \`cols=1, md.cols=2, lg.cols=4\`.`);
  L.push(`- Expressions: \`+ - * / % ** == != < > && || ?? ?:\`, \`a.b\`, \`a[i]\`, \`str.*\`, \`list.*\`, \`math.*\`, \`format.*\`. Familiar methods (nothing else exists): ${['string', 'list'].map((r) => `${r === 'string' ? 'text' : 'list'}.{${METHODS.filter((m) => m.receiver === r).map((m) => m.name).join(', ')}}`).join('; ')}.`);
  L.push('## Style properties (every component except drawing shapes)');
  for (const d of STYLE_PROP_LIST) L.push(`- \`${d.name}\`${d.aliases?.length ? ` (also ${d.aliases.map((a) => `\`${a}\``).join(', ')})` : ''}: ${d.type}${d.values ? ` ${d.values.join('|')}` : ''}`);
  L.push('## Components (positional first; `?` optional; `=` named)');
  for (const cat of reg.categories()) { L.push(`### ${cat}`); for (const s of reg.all().filter((x) => x.category === cat)) L.push(`- ${signature(s)}`); }
  L.push('## Examples (all compile without errors)');
  for (const e of exampleList()) L.push('```mdx2\n' + e.source + '\n```');
  return L.join('\n') + '\n';
}

export function coverage() {
  const all = reg.all(); const withEx = all.filter((s) => !!exampleOf(s));
  const ownProps = all.flatMap((s) => propIndex(s).own);
  return {
    components: all.length, withExample: withEx.length, withoutExample: all.length - withEx.length,
    ownPropertyDeclarations: ownProps.length, ownPropertiesWithDoc: ownProps.filter((p) => !!p.doc?.trim()).length,
    styleProperties: STYLE_PROP_LIST.length, styleAliases: STYLE_PROP_LIST.reduce((n, d) => n + (d.aliases?.length ?? 0), 0),
    methods: METHODS.length, breakpoints: Object.keys(BREAKPOINTS).length, fixtureExamples: exampleList().length,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = new URL('../docs/phase-2.7.5/generated/', import.meta.url); mkdirSync(dir, { recursive: true });
  const text = renderAiReference(); writeFileSync(new URL('ai-reference.txt', dir), text);
  const cov = { ...coverage(), tokens: countTokens(text) }; writeFileSync(new URL('coverage.json', dir), JSON.stringify(cov, null, 1) + '\n');
  console.log(cov);
}
