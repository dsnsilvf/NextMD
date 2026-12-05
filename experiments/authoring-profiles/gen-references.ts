/** Phase 2.7.4.2 — generates the three COMPARABLE authoring references (A current/corrected, B human, C compact) from ONE template and the registry.
 *  Same sections, same capabilities, same examples (the validated fixtures, converted); only names, the literal convention and the shared value vocabulary differ.
 *  Neither profile reference mentions the other profile. Every example is validated mechanically by tests/authoring-profiles.test.ts. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createDefaultRegistry } from '@nextmd/components';
import { convert, type Syntax } from './index.ts';
import { _internal } from './adapter.ts';
import { PROP_SYMBOLS, VALUE_MAP, type ProfileName } from './vocabulary.ts';
import { countTokens } from '@nextmd/tokens';

const REG = createDefaultRegistry(); const HERE = import.meta.dirname;
const SUBSET: [string, 'canvas' | undefined][] = [['row', undefined], ['column', undefined], ['box', undefined], ['grid', undefined], ['card', undefined], ['heading', undefined], ['text', undefined], ['caption', undefined], ['badge', undefined], ['button', undefined], ['input', undefined], ['checkbox', undefined], ['select', undefined], ['switch', undefined], ['accordion', undefined], ['canvas', undefined], ['rect', undefined], ['circle', undefined], ['polygon', undefined], ['path', undefined], ['text', 'canvas']];
const EXAMPLES = ['f01-layout', 'f04-form', 'f07-canvas', 'f09-components'];
export type RefId = 'A' | 'B' | 'C' | 'Q';
const syntaxOf: Record<RefId, Syntax> = { A: 'canonical', B: 'human', C: 'compact', Q: 'quoted' };

function compName(canon: string, s: Syntax) { if (s === 'canonical') return canon; return convert(`@${canon}()`, 'canonical', s).text.trim().slice(1).replace(/\(.*$/, ''); }
function sig(canon: string, scope: 'canvas' | undefined, s: Syntax) {
  const spec = REG.get(canon, scope)!; const pn = (n: string) => (s === 'canonical' ? n : _internal.profileNameOf(spec, s as ProfileName, n));
  const pos = spec.props.filter((p) => p.positional !== false && !p.universal && p.name !== 'id');
  const named = spec.props.filter((p) => p.positional === false && !p.universal && p.name !== 'id' && !['rightOf', 'leftOf', 'below', 'above', 'z', 'transition', 'animate', 'dash', 'cap', 'join', 'miterLimit', 'shadow', 'clip', 'mask', 'maskOpacity', 'rotate', 'opacity', 'click'].includes(p.name)).slice(0, 7);
  const drawing = spec.category === 'Drawing' && canon !== 'canvas' && canon !== 'text';
  const extra = drawing ? ['fill', 'stroke', 'strokeWidth', 'opacity', 'rotate'] : [];
  const nm2 = named.filter((p) => !(drawing && (extra.includes(p.name) || p.name === 'gap' || p.name === 'align')));
  const a = [...pos.map((p) => (p.required ? p.name : `${p.name}?`)), ...nm2.map((p) => `${pn(p.name)}=`), ...extra.map((x) => `${x}=`)];
  return `@${compName(canon, s)}${scope ? '' : ''}(${a.join(', ')})${spec.allowChildren ? '' : ''}${spec.body === 'nodes' ? ' { children }' : ''}`;
}
const q = (s: Syntax, v: string) => (s === 'canonical' ? v : `"${v}"`);
export function render(id: RefId): string {
  const s = syntaxOf[id]; const prof = s === 'canonical' ? null : (s as ProfileName); const canonNames = s === 'canonical' || s === 'quoted'; const nm = (sym: string) => { const x = PROP_SYMBOLS.find((y) => y.id === sym)!; return canonNames ? x.canonical[x.canonical.length - 1]! : s === 'human' ? x.human : x.compact; };
  const own = (id2: string) => PROP_SYMBOLS.find((y) => y.id === id2)!; void own;
  const tbl = (rows: [string, string][]) => rows.map(([a, b]) => `- ${a} — ${b}`).join('\n');
  const jv = Object.values(VALUE_MAP.justify!), jleg = Object.keys(VALUE_MAP.justify!);
  const lit = s === 'canonical'
    ? 'Strings and hex colours are quoted. Numbers, true/false and enum/palette words are written bare in named arguments: `gap=4`, `visible=false`, `justify=between`, `color=green`. Inside an expression a word must be a quoted string: `justify=wide ? "between" : "center"`.'
    : 'Every NAMED scalar value is a double-quoted string and is read by the property\'s type: `gap="4"`, `visible="false"`, `justify="space-between"`, `color="green"`, `width="50%"`. NOT quoted: expressions (`disabled=qty < 1`), bindings (`bind=qty`), actions (`click=qty += 1`), lists and objects (`[1, 2]`, `{a: 1}`) and identifiers. Positional arguments keep their natural form (`@circle(100, 100, 40)`, `@heading("Title", 2)`).';
  const justify = s === 'canonical' ? `\`justify\`: start | center | end | ${jleg.join(' | ')}` : `\`justify\`: start | center | end | ${jv.join(' | ')}`;
  const sizeTxt = canonNames ? 'Boxes: `w` `h` `minw` `maxw` `minh` `maxh`. `@canvas` and `@rect` take `width`/`height` (positional); `w=`/`h=` are NOT accepted there.' : `\`${nm('size.width')}\` and \`${nm('size.height')}\` (also \`${nm('size.minWidth')}\` \`${nm('size.maxWidth')}\` \`${nm('size.minHeight')}\` \`${nm('size.maxHeight')}\`) work on boxes, @canvas and @rect alike.`;
  const colorTxt = canonNames ? 'Text colour: `fg` (not `color`). Surface: `bg`. Accent of @button/@badge: `color`. In @canvas, `@text` uses `color`.' : s === 'human' ? 'Text colour: `color` (on @button/@badge, where `color` is the accent, the text colour is `textColor`). Surface: `background`. In @canvas, `@text` also uses `color`.' : 'Text colour: `fg`. Surface: `bg`. Accent of @button/@badge: `color`. In @canvas, `@text` uses `color`.';
  const styleRows: [string, string][] = [[`${nm('size.width')} ${nm('size.height')}`, 'number (px), "50%", "full", "auto", "fit"'], [`${nm('space.padding')} ${nm('space.margin')}`, 'spacing SCALE (×4 px): `' + q(s, '6') + '` = 24 px; `"24px"` = px; sides: ' + [nm('space.paddingTop'), nm('space.marginTop')].join(' ') + ' …'], [`${nm('surface.background')}`, 'colour, token, palette name or gradient'], [`${nm('surface.borderColor')} ${nm('surface.borderWidth')}`, 'border colour / width in px'], ['rounded', 'none | sm | md | lg | full | px'], ['gap', 'spacing scale'], [`${nm('text.fontSize')} ${nm('text.fontWeight')} ${nm('text.textAlign')}`, 'px · thin…black or 100–900 · left|center|right|justify'], ['items justify', 'items: start | center | end | stretch | baseline; ' + justify.replace(/^`justify`: /, 'justify: ')], ['grow opacity visible', 'number · 0–1 · true|false'], ['tracks / cols', 'grid `cols` number; responsive prefixes `md.` `sm.` (`md.cols`)']];
  const L: string[] = [];
  L.push(`# NextMD authoring reference — ${id === 'A' ? 'current syntax' : id === 'B' ? 'Human Syntax' : id === 'C' ? 'Compact Syntax' : 'Quoted-canonical (ablation)'}`);
  L.push('Output ONE document (.mdx2): Markdown + `@components`. Children go in `{ … }` opening on the SAME line; leaf components take no block. Indentation is cosmetic. `//` starts a comment.');
  L.push('## Syntax');
  L.push(`- ${lit}`);
  L.push('- Text never shares a line with `{` or with another component: `@card("A") { text }` and `@glyph("x") text` are errors. Put text on its own line inside the block.');
  L.push('- `{{ expr }}` interpolates ONLY in Markdown lines. String arguments are not interpolated: write `@badge("Items: " + n)`, not `@badge("Items: {{ n }}")`.');
  L.push('- `@state n = 0` · `@computed total = a * b` · `@if cond { … } @else { … }` · `@for i, x in list key=x.id { … }` (two names = index, item) · `@component Name(a, n: number = 1, v: binding) { … @slot }`.');
  L.push('- Call local components directly (`@Name(...)`); `@use` imports modules. A parameter that writes back to caller state is declared `v: binding`; `bind=` only accepts a `@state` name (or a binding parameter).');
  L.push('- Events/actions: `click=n += 1`, `click=name = ""`, `change=…`; expressions: `+ - * / % == != < > && || ?? ?:`, `a.b`, `a[i]`, `len() sum() format.currency()`.');
  L.push('## Components (signature: positional first, then named)');
  for (const [c, sc] of SUBSET) L.push(`- ${sig(c, sc, s)}${sc ? '  (inside @canvas)' : ''}`);
  L.push('## Style properties (boxes and text; NOT drawing shapes)');
  L.push(tbl(styleRows));
  L.push(`- ${sizeTxt}`); L.push(`- ${colorTxt}`);
  L.push('## Drawing');
  L.push('- Inside `@canvas` shapes use `fill`, `stroke` and `strokeWidth` (a NUMBER), `opacity`, `rotate`. Do NOT use the box properties (' + [nm('surface.background'), nm('surface.borderColor'), nm('surface.borderWidth')].join(', ') + ') on shapes.');
  L.push('- `@polygon([[x, y], …], fill=…)` takes a LIST of pairs (not an SVG string); `@path("M0 0 L10 10 Z")` takes SVG path data. `@text(x, y, "label", color=, size=, anchor=start|middle|end, bold=)` draws text in a canvas.');
  L.push('## Examples (all valid)');
  for (const e of EXAMPLES) { const src = readFileSync(join(HERE, 'fixtures', e + '.mdx2'), 'utf8'); L.push('```mdx2\n' + convert(src, 'canonical', s).text.trimEnd() + '\n```'); }
  void prof; return L.join('\n') + '\n';
}
if (process.argv[1]?.endsWith('gen-references.ts')) {
  const out = join(HERE, '../../docs/phase-2.7.4.2/references'); mkdirSync(out, { recursive: true }); const rows: unknown[] = [];
  for (const id of ['A', 'B', 'C', 'Q'] as RefId[]) { const t = render(id); writeFileSync(join(out, { A: 'A-current.txt', B: 'B-human.txt', C: 'C-compact.txt', Q: 'Q-quoted.txt' }[id]), t); rows.push({ id, ...countTokens(t) }); }
  writeFileSync(join(out, 'tokens.json'), JSON.stringify(rows, null, 1)); console.log(rows);
}
