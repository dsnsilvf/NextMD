/** Phase 2.7.6.2.2 — EVERY inline `@…` span (backticks, outside fenced blocks) in the maintained AI references that the language does not accept as-is is declared here, one entry per exact text.
 *  A span that is not listed must compile clean (it is an example presented as valid). There is no pattern, glob or per-file exemption: a new rejected span fails the test until someone classifies it. */
export interface Ctx { src: string; ctx: { pre?: string; post?: string }; }                     // valid once the surrounding state/wrapper it presupposes is supplied: must compile CLEAN there
export interface Frag { src: string; why: 'placeholder' | 'children-elided' | 'signature' | 'alternatives' | 'name-only' | 'header-only'; }   // illustrative: names a shape, not a document
export interface Neg { src: string; code: string; }                                              // intentionally wrong: the prose says so, the language must reject it with this code
const S = (pre: string) => ({ pre });
export const CTX: Ctx[] = [
  { src: '@input("Label", bind=var, error=cond ? "msg" : "")', ctx: S('@state var = ""\n@state cond = false\n') },
  { src: '@checkbox("Label", bind=flag)', ctx: S('@state flag = false\n') },
  { src: '@select("Label", bind=v, options=["a","b"])', ctx: S('@state v = "a"\n') },
  { src: '@button("Text", block=true, disabled=cond, click=n++)', ctx: S('@state n = 0\n@state cond = false\n') },
  { src: '@input("", placeholder="Search…", bind=q)', ctx: S('@state q = ""\n') },
  { src: '@input("Label", bind=v, error=len(v) == 0 ? "Required" : "")', ctx: S('@state v = ""\n') },
  { src: '@select("Plan", bind=p, options=["Free","Pro"])', ctx: S('@state p = "Free"\n') },
  { src: '@text("Hi " + name)', ctx: S('@state name = "Ana"\n') },
  { src: '@badge("Items: " + n)', ctx: S('@state n = 1\n') },
  { src: '@computed total = a + b', ctx: S('@state a = 1\n@state b = 2\n') },
  { src: '@computed y = x * 2', ctx: S('@state x = 1\n') },
  { src: '@computed t = a * b', ctx: S('@state a = 1\n@state b = 2\n') },
  { src: '@text(x, y, "…")', ctx: { pre: '@state x = 10\n@state y = 10\n@canvas(100, 50) {\n  ', post: '\n}' } },
  { src: '@slot(row, item=x)', ctx: { pre: '@component C(x) {\n  ', post: '\n}' } },
  { src: '@slot(footer)', ctx: { pre: '@component C(x) {\n  ', post: '\n}' } },
  { src: '@table { @thead { @tr { @th("Name") } } @tbody { @for r in rows key=r.id { @tr { @td(r.name) } } } }', ctx: S('@state rows = [{id: 1, name: "a"}]\n') },
  { src: '@Stat(label="Revenue", value="$24k", trend="+12%")', ctx: S('@component Stat(label, value, trend = "") {\n  @card {\n    @text(label)\n  }\n}\n') },
  { src: '@for r in rows key=r.id { @Stat(r.label, r.value) }', ctx: S('@component Stat(label, value) {\n  @card {\n    @text(label)\n  }\n}\n@state rows = [{id: 1, label: "a", value: 2}]\n') },
  { src: '@useTheme(t)', ctx: S('@theme(t) {\n  primary: "#111111"\n}\n') },
  { src: '@useTheme("name")', ctx: S('@theme(name) {\n  primary: "#111111"\n}\n') },
  { src: '@useTheme("brand")', ctx: S('@theme(brand) {\n  primary: "#111111"\n}\n') },
  { src: '@card(style=panel)', ctx: S('@theme(brand) {\n  @style(panel) {\n    bg: "#fff"\n  }\n}\n@useTheme("brand")\n') },
];
export const FRAG: Frag[] = [
  ...['@name(args)', '@row(args)', '@Name(args)', '@canvas(width, height)', '@icon(x, y, "name", size)'].map((src) => ({ src, why: 'placeholder' as const })),
  ...['@component', '@module', '@components', '@emit(...)', '@thead/@tbody/@tr/@th/@td'].map((src) => ({ src, why: 'name-only' as const })),
  ...['@icon(x, y, "name", size, color=...)', '@navitem("Home", icon="home", active=cond, click=…)', '@form(submit=…, valid=expr, submitText="Save")', '@form(submit=, valid=, loading=, submitText=)', '@canvas(width, height, padding=16, bg=, grid=)', '@animation(name, duration=) { @keyframe(offset, scale=, dx=) }', '@animation(name, duration)', '@polygon([[x,y],…])', '@component Name(param, p2: number = 1, v: binding, act: action)', '@slot(name, required=true, max=1)', '@patch("x", prop=v)', '@fill(row, as=d)', '@fill(name)', '@slider(min,max)', '@link("Docs", href="https://…")', '@state x = v', '@computed y = expr'].map((src) => ({ src, why: 'signature' as const })),
  ...['@chart.line|area|bar|donut|pie|scatter|radar', '@button("Save", click=save(), variant=primary|secondary|ghost|danger|outline, disabled=cond)'].map((src) => ({ src, why: 'alternatives' as const })),
  ...['@for item in list key=item.id'].map((src) => ({ src, why: 'header-only' as const })),
  ...['@name(args) { children }', '@shell { @header {…} @sidebar(w=220) {…} @main {…} @footer {…} }', '@shell(height=640) { @header { … } @sidebar(w=220) { … } @main { … } @footer { … } }', '@for i, r in rows key=r[0] { … }', '@for i, x in list key=x.id { … }', '@if cond { … } @else { … }', '@if c { … } @else { … }', '@Card2("A") { … }', '@fill(footer) { … }',
    '@column(h=full) { header, @scrollarea(grow=1) { … }, footer }', '@column(h=full) { @box(h=48) { … } @scrollarea(grow=1) { … } @box(h=56) { … } }', '@tabs(bind=tab) { @tab("One") { … } @tab("Two") { … } }', '@accordion("Title") { … }', '@theme(name) { token: value … }', '@variant(button.danger) { … }', '@hover { … }',
    '@component Name(a, b: number = 1, act: action, v: binding) { … @slot }', '@component Name(a, n: number = 1, v: binding) { … @slot }'].map((src) => ({ src, why: 'children-elided' as const })),
];
export const NEG: Neg[] = [
  { src: '@box { hi }', code: 'unexpected-text' },
  { src: '@badge { … Ok }', code: 'unexpected-text' },
];
