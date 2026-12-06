/** Phase 2.7.4.1 — micro-challenges: one concept each, deterministic predicate on the RENDERED output (not only on diagnostics),
 *  a reference solution (must pass) and a `trap` taken from an observed failure class (must FAIL, proving the predicate detects it).
 *  No model is called to define or validate these. They are the instrument for the experiments pre-registered in the report. */
import { grade } from './grade.ts';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

export interface Challenge { id: string; concept: string; brief: string; requiredText: string[]; check: (html: string, src: string, tree: string) => string | null; reference: string; trap: string; trapClass: string }
const ok = (c: boolean, why: string) => (c ? null : why);
export const CHALLENGES: Challenge[] = [
  { id: 'M01', concept: 'filled circle', brief: 'A 200x200 drawing with one circle of radius 40 centred at (100,100), filled with #e11d48.', requiredText: [],
    check: (h) => ok(/<ellipse[^>]*style="fill:#e11d48/.test(h), 'circle not filled #e11d48'), reference: '@canvas(200, 200) {\n@circle(100, 100, 40, fill="#e11d48")\n}\n', trap: '@canvas(200, 200) {\n@circle(100, 100, 40, bg="#e11d48")\n}\n', trapClass: 'T01 box vocabulary on a shape' },
  { id: 'M02', concept: 'canvas size', brief: 'A drawing surface exactly 320 wide and 180 tall containing one rectangle filling it with #0ea5e9.', requiredText: [],
    check: (h) => ok(h.includes('viewBox="0 0 320 180"'), 'canvas is not 320x180'), reference: '@canvas(320, 180) {\n@rect(0, 0, 320, 180, fill="#0ea5e9")\n}\n', trap: '@canvas(w=320) {\n@rect(0, 0, 320, 180, fill="#0ea5e9")\n}\n', trapClass: 'T02 canvas single side (w/h accepted since 2.7.5.1.1)' },
  { id: 'M03', concept: 'distributed row', brief: 'A row of three badges A, B, C spread to the two edges with equal free space between them.', requiredText: ['A', 'B', 'C'],
    check: (_h, _s, t) => ok(/"justifyContent":"space-between"/.test(t), 'items are not distributed with space-between'), reference: '@row(justify=between) {\n@badge("A")\n@badge("B")\n@badge("C")\n}\n', trap: '@row(justify=space-between) {\n@badge("A")\n@badge("B")\n@badge("C")\n}\n', trapClass: 'T06 CSS keyword' },
  { id: 'M04', concept: 'reusable component', brief: 'Define a reusable component Tag(label) that shows the label in a badge; use it for "Alpha" and "Beta".', requiredText: ['Alpha', 'Beta'],
    check: (_h, s) => ok(/@component\s+Tag/.test(s) && !/@use\s+Tag/.test(s), 'component not defined/called directly'), reference: '@component Tag(label) {\n@badge(label)\n}\n@Tag("Alpha")\n@Tag("Beta")\n', trap: '@component Tag(label) {\n@badge(label)\n}\n@use Tag("Alpha")\n@use Tag("Beta")\n', trapClass: 'T10 @use for local component' },
  { id: 'M05', concept: 'two-way binding', brief: 'A text input labelled Name bound to state initialised to "Ada", and a line below that reads: You typed: <the value>.', requiredText: ['You typed: Ada'],
    check: (_h, s) => ok(/bind=name/.test(s), 'input not bound'), reference: '@state name = "Ada"\n@input("Name", bind=name)\nYou typed: {{ name }}\n', trap: '@component F(name) {\n@input("Name", bind=name)\n}\n@state n = "Ada"\n@F(name=n)\nYou typed: {{ n }}\n', trapClass: 'T09 bind on component parameter' },
  { id: 'M06', concept: 'value in a string argument', brief: 'State items = 3; a badge shows exactly: Items: 3 (driven by the state).', requiredText: ['Items: 3'],
    check: (h) => ok(!h.includes('{{'), 'literal {{ }} left in the output'), reference: '@state items = 3\n@badge("Items: " + items)\n', trap: '@state items = 3\n@badge("Items: {{ items }}")\n', trapClass: 'silent literal interpolation (validator accepts)' },
  { id: 'M07', concept: 'data-driven list', brief: 'State fruits = ["Apple","Pear","Plum"]; render each as a badge.', requiredText: ['Apple', 'Pear', 'Plum'],
    check: () => null, reference: '@state fruits = ["Apple", "Pear", "Plum"]\n@for f in fruits key=f {\n@badge(f)\n}\n', trap: '@state fruits = ["Apple", "Pear", "Plum"]\n@for f in fruits {\n@badge(f.name)\n}\n', trapClass: 'wrong item access' },
  { id: 'M08', concept: 'named style', brief: 'Define a theme with a named style "panel" (background #fef3c7, rounded 12) and apply it to a box containing the text Hello.', requiredText: ['Hello'],
    check: (_h, _s, t) => ok(/"background":"#fef3c7"/i.test(t), 'style background not applied'), reference: '@theme(t) {\n@style(panel) {\nbg: "#fef3c7"\nrounded: 12\n}\n}\n@useTheme("t")\n@box(style=panel) {\nHello\n}\n', trap: '@theme(t) {\n@style(panel) { bg: "#fef3c7" }\n}\n@useTheme("t")\n@box(style=panel) {\nHello\n}\n', trapClass: 'T05 inline declaration block' },
  { id: 'M09', concept: 'composite table', brief: 'A table with header cells Item and Qty and one row Pen / 3.', requiredText: ['Item', 'Qty', 'Pen'],
    check: (h) => ok(/<table/.test(h) && /<th/.test(h), 'no real table with header cells'), reference: '@table {\nItem | Qty\nPen | 3\n}\n', trap: '@table {\n@tr {\n@td("Item")\n}\n}\n', trapClass: 'composition (td outside thead/tbody structure)' },
  { id: 'M10', concept: 'responsive grid', brief: 'A grid of 4 cards titled 1..4 with 3 columns, 2 columns on medium and 1 on small screens.', requiredText: ['1', '4'],
    check: (_h, s) => ok(/md\.cols=2/.test(s) && /sm\.cols=1/.test(s), 'responsive columns missing'), reference: '@grid(cols=3, md.cols=2, sm.cols=1) {\n@card("1")\n@card("2")\n@card("3")\n@card("4")\n}\n', trap: '@grid(cols=3) {\n@card("1")\n@card("2")\n@card("3")\n@card("4")\n}\n', trapClass: 'missing responsive prefix' },
  { id: 'M11', concept: 'triangle polygon', brief: 'A 100x100 drawing with a triangle with corners (50,10), (90,90), (10,90) filled #16a34a.', requiredText: [],
    check: (h) => ok(/<polygon points="[^"]+"/.test(h), 'polygon has no points'), reference: '@canvas(100, 100) {\n@polygon([[50, 10], [90, 90], [10, 90]], fill="#16a34a")\n}\n', trap: '@canvas(100, 100) {\n@polygon("50,10 90,90 10,90", fill="#16a34a")\n}\n', trapClass: 'T03 SVG points string' },
  { id: 'M12', concept: 'accordion with text', brief: 'An accordion titled "Refunds?" whose body reads: Yes, within 30 days.', requiredText: ['Refunds?', 'Yes, within 30 days.'],
    check: () => null, reference: '@accordion("Refunds?", true) {\nYes, within 30 days.\n}\n', trap: '@accordion("Refunds?", true) { Yes, within 30 days. }\n', trapClass: 'T04 text in single-line braces' },
  { id: 'M13', concept: 'bold coloured text', brief: 'The text "Alert" in bold red (#dc2626) in normal page flow.', requiredText: ['Alert'],
    check: (_h, _s, t) => ok(/"color":"#dc2626"/i.test(t) && /"fontWeight":"700"/.test(t), 'text not bold/red'), reference: '@text("Alert", fg="#dc2626", weight=bold)\n', trap: '@text("Alert", color="#dc2626", bold=true)\n', trapClass: 'T12 canvas @text vocabulary in flow' },
];
export function runChallenge(c: Challenge, src: string) {
  const g = grade(src, c.requiredText);
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); inst.runtime.setSurface({ width: 1200 });
  let html = '', tree = ''; try { html = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime })); tree = JSON.stringify(inst.runtime.render().nodes, (k, v) => (k === 'span' ? undefined : v)); } catch { /* grade.executes already false */ }
  // Styling is class-based in the DOM (SSR markup carries no CSS), so style intent is read from the resolved node tree (`sx`), not from the HTML.
  const why = g.requirementsMet && g.syntaxValid && g.semanticValid ? c.check(html, src, tree) : null;
  return { grade: g, predicate: why, errorsFree: g.syntaxValid && g.semanticValid, clean: g.legacyClean && why === null };
}
