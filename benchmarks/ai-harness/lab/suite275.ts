/** Phase 2.7.5 — realistic scenario suite (6 scenarios). Each has a brief that names NO properties, a check that runs on the RESOLVED output after scripted interaction,
 *  a canonical reference solution and traps (observed-failure shapes) that MUST fail the check. Offline validation: tests/suite275.test.ts.
 *  R4/R5 reuse the 2.7.4.2 holdouts H3/H2 unchanged (continuity with the earlier decision data); R1, R2, R3, R6 are new. */
import { SCENARIOS, type Scenario } from './scenarios.ts';

const ok = (c: boolean, why: string) => (c ? null : why);
const H = (id: string) => SCENARIOS.find((s) => s.id === id)!;
export const SUITE: (Scenario & { realism: string })[] = [
  { id: 'R1', stage: 'holdout', realism: 'catalog page with a responsive product grid', concept: 'responsive columns inside a card',
    brief: 'A catalog page: a card titled "Catalog" containing a grid of six product cards titled "Product 1" to "Product 6". The grid shows three columns on wide screens, two on medium screens and one on small screens, with a gap of 3 on the spacing scale.',
    requiredText: ['Catalog', 'Product 1', 'Product 6'],
    check: (e) => { const g = (w: number) => { e.width(w); return e.all('grid')[0]?.props.cols; }; const cols = [g(1200), g(800), g(500)]; if (cols.join() !== '3,2,1') return `columns ${cols.join('/')} instead of 3/2/1`; e.width(1200); return ok(e.all('grid')[0]?.props.gap === 3, 'gap is not 3'); },
    reference: '@card("Catalog") {\n  @grid(cols=3, md.cols=2, sm.cols=1, gap=3) {\n    @card("Product 1")\n    @card("Product 2")\n    @card("Product 3")\n    @card("Product 4")\n    @card("Product 5")\n    @card("Product 6")\n  }\n}\n',
    traps: [{ class: 'mobile-first breakpoint ladder', src: '@card("Catalog") {\n  @grid(cols=1, md.cols=2, lg.cols=3, gap=3) {\n    @card("Product 1")\n    @card("Product 2")\n    @card("Product 3")\n    @card("Product 4")\n    @card("Product 5")\n    @card("Product 6")\n  }\n}\n' }] },
  { id: 'R2', stage: 'holdout', realism: 'live search over a list', concept: 'string methods in a reactive filter',
    brief: 'A list of the names Ana, Bruno, Carla and Davi with a search input labelled "Search" above it. The list shows only the names that contain what was typed, ignoring upper and lower case. With nothing typed all four names are shown.',
    requiredText: ['Ana', 'Bruno', 'Carla', 'Davi'],
    check: (e) => { const all4 = () => ['Ana', 'Bruno', 'Carla', 'Davi'].every((n) => e.text().includes(n)); if (!all4()) return 'not all names shown initially'; e.setInput('Search', 'AN'); const t = e.text(); if (!t.includes('Ana') || t.includes('Bruno') || t.includes('Carla') || t.includes('Davi')) return 'searching "AN" should leave only Ana'; e.setInput('Search', ''); return ok(all4(), 'clearing the search should show everyone again'); },
    reference: '@state names = ["Ana", "Bruno", "Carla", "Davi"]\n@state query = ""\n@column(gap=3) {\n  @input("Search", bind=query)\n  @for n in names key=n {\n    @if n.toLowerCase().includes(query.toLowerCase()) {\n      @text(n)\n    }\n  }\n}\n',
    traps: [{ class: 'case-sensitive match', src: '@state names = ["Ana", "Bruno", "Carla", "Davi"]\n@state query = ""\n@column(gap=3) {\n  @input("Search", bind=query)\n  @for n in names key=n {\n    @if n.includes(query) {\n      @text(n)\n    }\n  }\n}\n' }, { class: 'static list', src: '@input("Search")\n@text("Ana")\n@text("Bruno")\n@text("Carla")\n@text("Davi")\n' }] },
  { id: 'R3', stage: 'holdout', realism: 'styled profile card', concept: 'spacing, radius, colour and alignment on one container',
    brief: 'A profile card for "Ana Souza": inside it a heading with the name and a line "Designer". The card has spacing of 4 on the spacing scale on all sides, large rounded corners, a light grey background (#f3f4f6) and centred text.',
    requiredText: ['Ana Souza', 'Designer'],
    check: (e) => { const h = JSON.stringify(e.all().map((n) => n.sx ?? {})); const miss = [['padding 4 (spacing scale)', /"padding":"calc\(4 /], ['rounded corners', /"borderRadius":"(?!0)/], ['background #f3f4f6', /"background":"#f3f4f6"/i], ['centred text', /"textAlign":"center"/]].filter(([, re]) => !(re as RegExp).test(h)).map(([n]) => n); return ok(miss.length === 0, `missing: ${miss.join(', ')}`); },
    reference: '@box(pad=4, rounded=lg, bg="#f3f4f6", ta=center) {\n  @heading("Ana Souza", 3)\n  Designer\n}\n',
    traps: [{ class: 'no styling', src: '@card("Ana Souza") {\n  Designer\n}\n' }] },
  { ...H('H3'), id: 'R4', stage: 'holdout', realism: 'sign-up form with validation', concept: 'validated form (string method in an expression)' } as Scenario & { realism: string },
  { ...H('H2'), id: 'R5', stage: 'holdout', realism: 'data-driven bar chart', concept: 'data-driven drawing' } as Scenario & { realism: string },
  { id: 'R6', stage: 'holdout', realism: 'counter with reset', concept: 'string concatenation in text, increment, disabled expression',
    brief: 'A counter that starts at 0 and shows "Count: 0". A button "+" adds one to it. A button "Reset" sets it back to 0 and is disabled while the count is 0.',
    requiredText: ['Count: 0', '+', 'Reset'],
    check: (e) => { const reset = () => e.all('button').find((b) => b.props.text === 'Reset'); if (!e.text().includes('Count: 0') || !reset()?.props.disabled) return 'initial state: expected "Count: 0" and Reset disabled'; e.click('+'); if (!e.text().includes('Count: 1') || reset()?.props.disabled) return 'after "+": expected "Count: 1" and Reset enabled'; e.click('Reset'); return ok(e.text().includes('Count: 0'), 'Reset did not return to 0'); },
    reference: '@state n = 0\n@text("Count: " + n)\n@button("+", click=n += 1)\n@button("Reset", click=n = 0, disabled=n == 0)\n',
    traps: [{ class: 'interpolation inside a string argument', src: '@state n = 0\n@text("Count: {{ n }}")\n@button("+", click=n += 1)\n@button("Reset", click=n = 0, disabled=n == 0)\n' }] },
];
