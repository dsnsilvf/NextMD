/** Phase 2.7.4.1 — deterministic "prior-knowledge" probe battery. NO model calls.
 *  Each probe is a small snippet an author with HTML/CSS/Tailwind/SVG/JSX priors might plausibly write. `origin`:
 *   observed = taken from a real model generation in the 2.7.3 raw data; hypothetical = written by the investigator (NOT observed model behaviour).
 *  (2.7.6.1: verbatim copy of benchmarks/ai-harness/investigate/probes.mts writing to docs/phase-2.7.6.1/data/probes-now.json; the battery is NOT edited.) */
import { writeFileSync, mkdirSync } from 'node:fs';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

interface Probe { id: string; concept: string; prior: string; origin: 'observed' | 'hypothetical'; src: string; note?: string }
const P: Probe[] = [
  // --- alignment / distribution vocabulary
  { id: 'justify-space-between', concept: 'distribute', prior: 'CSS', origin: 'observed', src: '@row(justify=space-between) {\n@badge("a")\n@badge("b")\n}' },
  { id: 'justify-between', concept: 'distribute', prior: 'Tailwind', origin: 'hypothetical', src: '@row(justify=between) {\n@badge("a")\n@badge("b")\n}' },
  { id: 'justify-content', concept: 'distribute', prior: 'CSS', origin: 'hypothetical', src: '@row(justify-content=center) {\n@badge("a")\n}' },
  { id: 'items-center', concept: 'align-cross', prior: 'Tailwind', origin: 'observed', src: '@row(items=center) {\n@badge("a")\n}' },
  { id: 'align-center-row', concept: 'align-cross', prior: 'CSS', origin: 'observed', src: '@row(align=center) {\n@badge("a")\n}' },
  { id: 'align-items-center', concept: 'align-cross', prior: 'CSS', origin: 'hypothetical', src: '@row(alignItems=center) {\n@badge("a")\n}' },
  { id: 'flex-row-on-row', concept: 'direction', prior: 'CSS', origin: 'observed', src: '@row(flex=row) {\n@badge("a")\n}' },
  { id: 'flex-1', concept: 'grow', prior: 'Tailwind', origin: 'hypothetical', src: '@row {\n@box(flex=1) {\n@badge("a")\n}\n}' },
  { id: 'grow-1', concept: 'grow', prior: 'CSS', origin: 'observed', src: '@row {\n@box(grow=1) {\n@badge("a")\n}\n}' },
  { id: 'gap-px-string', concept: 'spacing', prior: 'CSS', origin: 'hypothetical', src: '@row(gap="16px") {\n@badge("a")\n}' },
  { id: 'padding-long', concept: 'spacing', prior: 'CSS', origin: 'hypothetical', src: '@box(padding=16) {\n@badge("a")\n}' },
  { id: 'pad-scale', concept: 'spacing', prior: 'NextMD', origin: 'observed', src: '@box(pad=4) {\n@badge("a")\n}' },
  // --- colour vocabulary
  { id: 'bg-on-box', concept: 'colour', prior: 'CSS', origin: 'observed', src: '@box(bg="#f00") {\n@badge("a")\n}' },
  { id: 'background-on-box', concept: 'colour', prior: 'CSS', origin: 'hypothetical', src: '@box(background="#f00") {\n@badge("a")\n}' },
  { id: 'color-on-text', concept: 'colour', prior: 'CSS', origin: 'observed', src: '@text("hi", color="#f00")' },
  { id: 'fg-on-text', concept: 'colour', prior: 'NextMD', origin: 'observed', src: '@text("hi", fg="#f00")' },
  { id: 'bold-on-text', concept: 'weight', prior: 'canvas @text has bold', origin: 'observed', src: '@text("hi", bold=true)' },
  { id: 'weight-bold-text', concept: 'weight', prior: 'CSS', origin: 'observed', src: '@text("hi", weight=bold)' },
  { id: 'bg-on-circle', concept: 'colour-shape', prior: 'NextMD box prop', origin: 'observed', src: '@canvas(100, 100) {\n@circle(50, 50, 20, bg="#f00")\n}' },
  { id: 'fill-on-circle', concept: 'colour-shape', prior: 'SVG', origin: 'hypothetical', src: '@canvas(100, 100) {\n@circle(50, 50, 20, fill="#f00")\n}' },
  { id: 'color-on-circle', concept: 'colour-shape', prior: 'text-like', origin: 'observed', src: '@canvas(100, 100) {\n@polygon([[0,0],[10,0],[5,9]], color="#f00")\n}' },
  { id: 'border-bw-on-shape', concept: 'stroke', prior: 'NextMD box prop', origin: 'observed', src: '@canvas(100, 100) {\n@arc(50, 50, 12, start=200, sweep=140, stroke="#fff", bw=2)\n}' },
  { id: 'stroke-width-kebab', concept: 'stroke', prior: 'SVG', origin: 'hypothetical', src: '@canvas(100, 100) {\n@circle(50, 50, 20, stroke="#000", stroke-width=2)\n}' },
  { id: 'strokeWidth', concept: 'stroke', prior: 'JSX/SVG', origin: 'hypothetical', src: '@canvas(100, 100) {\n@circle(50, 50, 20, stroke="#000", strokeWidth=2)\n}' },
  { id: 'rect-w-h-named', concept: 'size-shape', prior: 'SVG', origin: 'hypothetical', src: '@canvas(100, 100) {\n@rect(x=0, y=0, w=10, h=10, fill="#f00")\n}' },
  { id: 'rect-width-height', concept: 'size-shape', prior: 'SVG', origin: 'hypothetical', src: '@canvas(100, 100) {\n@rect(0, 0, width=10, height=10, fill="#f00")\n}' },
  // --- canvas sizing
  { id: 'canvas-w-h', concept: 'size-canvas', prior: 'NextMD universal', origin: 'observed', src: '@canvas(w=640, h=400) {\n@circle(5, 5, 2, fill="#f00")\n}' },
  { id: 'canvas-width-height-named', concept: 'size-canvas', prior: 'HTML', origin: 'hypothetical', src: '@canvas(width=640, height=400) {\n@circle(5, 5, 2, fill="#f00")\n}' },
  { id: 'canvas-w-full', concept: 'size-canvas', prior: 'NextMD universal', origin: 'observed', src: '@canvas(width=640, height=400, w="full") {\n@circle(5, 5, 2, fill="#f00")\n}' },
  { id: 'canvas-viewbox', concept: 'size-canvas', prior: 'SVG', origin: 'hypothetical', src: '@canvas(viewBox="0 0 100 100") {\n@circle(5, 5, 2, fill="#f00")\n}' },
  { id: 'polygon-string-points', concept: 'points', prior: 'SVG', origin: 'observed', src: '@canvas(100, 100) {\n@polygon("0,0 10,0 5,9", fill="#f00")\n}' },
  { id: 'polygon-list-points', concept: 'points', prior: 'NextMD', origin: 'observed', src: '@canvas(100, 100) {\n@polygon([[0,0],[10,0],[5,9]], fill="#f00")\n}' },
  { id: 'path-d', concept: 'path', prior: 'SVG', origin: 'observed', src: '@canvas(100, 100) {\n@path("M0 0 L10 10 Z", fill="#f00")\n}' },
  { id: 'node-shape-ellipse', concept: 'enum-shape', prior: 'flowchart', origin: 'observed', src: '@canvas(200, 100) {\n@node(10, 10, "a", shape=ellipse)\n}' },
  { id: 'opacity-zero', concept: 'opacity', prior: 'CSS', origin: 'observed', src: '@canvas(100, 100) {\n@circle(50, 50, 20, fill="#f00", opacity=0.0)\n}' },
  { id: 'stroke-none', concept: 'none-keyword', prior: 'SVG/CSS', origin: 'observed', src: '@canvas(100, 100) {\n@circle(50, 50, 20, fill="#f00", stroke=none)\n}' },
  // --- block / text composition
  { id: 'inline-text-in-brace', concept: 'content-block', prior: 'JSX/HTML', origin: 'observed', src: '@accordion("Q?") { Yes, anytime. }' },
  { id: 'multiline-text-in-brace', concept: 'content-block', prior: 'JSX/HTML', origin: 'hypothetical', src: '@accordion("Q?") {\nYes, anytime.\n}' },
  { id: 'badge-glyph-text-block-doc', concept: 'content-block', prior: 'llms.txt example', origin: 'hypothetical', src: '@badge { @glyph("check") Ok }', note: 'This exact form is shown in 2.7.3 llms.txt' },
  { id: 'button-glyph-text-same-line', concept: 'content-block', prior: 'JSX', origin: 'observed', src: '@state n = 0\n@button(click=n++) { @glyph("star") Cart ({{ n }}) }' },
  { id: 'glyph-then-text-line', concept: 'content-block', prior: 'Markdown', origin: 'observed', src: '@state n = 0\n@glyph("home") Cart ({{ n }})' },
  { id: 'button-block-label-lines', concept: 'content-block', prior: 'NextMD', origin: 'hypothetical', src: '@state n = 0\n@button(click=n++) {\n@glyph("star")\nCart ({{ n }})\n}' },
  { id: 'button-icon-prop', concept: 'content-block', prior: 'NextMD', origin: 'hypothetical', src: '@state n = 0\n@button("Cart", icon="star", click=n++)' },
  // --- strings / interpolation / expressions
  { id: 'interp-in-string-arg', concept: 'interpolation', prior: 'JS/JSX', origin: 'observed', src: '@state n = 0\n@badge("Cart: {{ n }}")' },
  { id: 'interp-concat', concept: 'interpolation', prior: 'JS', origin: 'hypothetical', src: '@state n = 0\n@badge("Cart: " + n)' },
  { id: 'interp-template-literal', concept: 'interpolation', prior: 'JS', origin: 'hypothetical', src: '@state n = 0\n@badge(`Cart: ${n}`)' },
  { id: 'interp-dollar-brace-in-string', concept: 'interpolation', prior: 'JS', origin: 'observed', src: '@state p = 5\n@heading("${{ p }}", level=3)' },
  { id: 'ternary', concept: 'expression', prior: 'JS', origin: 'observed', src: '@state a = true\n@heading("x", level=3, fg=a ? "#f00" : "#00f")' },
  { id: 'string-method', concept: 'expression', prior: 'JS', origin: 'hypothetical', src: '@state s = "A"\n@badge(s.toLowerCase())' },
  { id: 'array-method', concept: 'expression', prior: 'JS', origin: 'hypothetical', src: '@state xs = [1,2]\n@badge(xs.length)' },
  { id: 'len-fn', concept: 'expression', prior: 'NextMD', origin: 'observed', src: '@state xs = [1,2]\n@badge(len(xs))' },
  { id: 'bare-word-enum-hyphen', concept: 'enum', prior: 'CSS', origin: 'observed', src: '@row(wrap=true, justify=space-around) {\n@badge("a")\n}' },
  // --- state / binding
  { id: 'bind-non-state', concept: 'binding', prior: 'Vue/React', origin: 'observed', src: '@component P(email: binding) {\n@input("E", bind=email)\n}\n@state e = ""\n@P(email=e)' },
  { id: 'bind-component-param-untyped', concept: 'binding', prior: 'Vue/React', origin: 'observed', src: '@component P(email) {\n@input("E", bind=email)\n}\n@state e = ""\n@P(email=e)' },
  { id: 'use-for-local-component', concept: 'component', prior: 'JSX/Vue', origin: 'observed', src: '@component C(t) {\n@card(t)\n}\n@use C("x")' },
  { id: 'call-local-component', concept: 'component', prior: 'JSX', origin: 'hypothetical', src: '@component C(t) {\n@card(t)\n}\n@C("x")' },
  // --- theme / style declarations
  { id: 'style-inline-decl', concept: 'declaration', prior: 'CSS', origin: 'observed', src: '@theme(t) {\n@style(a) { bg: "#fff" }\n}\n@useTheme("t")' },
  { id: 'style-multiline-decl', concept: 'declaration', prior: 'CSS', origin: 'hypothetical', src: '@theme(t) {\n@style(a) {\nbg: "#fff"\n}\n}\n@useTheme("t")' },
  { id: 'theme-font-stack', concept: 'font', prior: 'CSS', origin: 'observed', src: '@theme(t) {\nfont: "Georgia, serif"\n}\n@useTheme("t")' },
  { id: 'font-generic-serif', concept: 'font', prior: 'CSS', origin: 'hypothetical', src: '@theme(t) {\nfont: "serif"\n}\n@useTheme("t")' },
  { id: 'theme-name-with-dash', concept: 'name', prior: 'CSS', origin: 'hypothetical', src: '@theme(my-theme) {\nprimary: "#f00"\n}\n@useTheme("my-theme")' },
  // --- composition / children rules
  { id: 'row-in-shell', concept: 'children', prior: 'HTML (div in div)', origin: 'observed', src: '@shell(height=300) {\n@row {\n@badge("a")\n}\n}' },
  { id: 'shell-height', concept: 'size', prior: 'CSS', origin: 'observed', src: '@shell(height=300) {\n@main {\n@badge("a")\n}\n}' },
  { id: 'style-in-style', concept: 'children', prior: 'CSS nesting', origin: 'observed', src: '@theme(t) {\n@style(a) {\n@style(b)\n}\n}' },
  { id: 'row-h-full', concept: 'size', prior: 'Tailwind', origin: 'observed', src: '@row(h="full") {\n@badge("a")\n}' },
  { id: 'row-h-full-bare', concept: 'size', prior: 'Tailwind', origin: 'observed', src: '@row(h=full) {\n@badge("a")\n}' },
  { id: 'heading-level-positional', concept: 'positional', prior: 'HTML h1-h6', origin: 'observed', src: '@heading("T", 2)' },
  { id: 'heading-level-named', concept: 'positional', prior: 'HTML', origin: 'observed', src: '@heading("T", level=2)' },
  { id: 'table-pipes', concept: 'data', prior: 'Markdown', origin: 'hypothetical', src: '| a | b |\n|---|---|\n| 1 | 2 |' },
  { id: 'table-nextmd', concept: 'data', prior: 'NextMD', origin: 'observed', src: '@table {\nName | Qty\nPen | 3\n}' },
  { id: 'list-where-all', concept: 'logic', prior: 'JS filter', origin: 'observed', src: '@state c = "All"\n@state xs = [{c: "A"}]\n@computed s = list.where(xs, "c", c)\n@for x in s key=x.c {\n@badge(x.c)\n}', note: 'valid syntax; filters out everything when c="All"' },
];

const rows: unknown[] = [];
for (const p of P) {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: p.src } as never); inst.runtime.setSurface({ width: 1000 });
  const diags = [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((d) => d.severity !== 'info');
  let html = ''; try { html = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime })); } catch (e) { html = `RENDER-THROW ${(e as Error).message}`; }
  rows.push({ ...p, verdict: diags.some((d) => d.severity === 'error') ? 'error' : diags.length ? 'warning' : 'accepted', diags: diags.map((d: any) => ({ s: d.severity, c: d.code, m: d.message, h: d.hint })), htmlLen: html.length, html: html.slice(0, 700) });
}
mkdirSync('docs/phase-2.7.6.1/data', { recursive: true });
writeFileSync('docs/phase-2.7.6.1/data/probes-now.json', JSON.stringify(rows, null, 1));
for (const r of rows as any[]) console.log(r.verdict.padEnd(8), r.origin.slice(0, 4), r.id.padEnd(32), r.diags.map((d: any) => d.c).slice(0, 3).join(','), '|', (r.diags[0]?.m ?? '').slice(0, 70));
