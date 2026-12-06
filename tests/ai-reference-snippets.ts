/** Phase 2.7.6.2.2 — EVERY inline `@…` span (backticks, outside fenced blocks) in the maintained AI references that the language does not accept as-is is declared here, one entry per exact text.
 *  A span that is not listed must compile clean (it is an example presented as valid). There is no pattern, glob or per-file exemption: a new rejected span fails the test until someone classifies it. */
export interface Ctx { src: string; ctx: { pre?: string; post?: string }; }                     // valid once the surrounding state/wrapper it presupposes is supplied: must compile CLEAN there
export interface Frag { src: string; why: 'placeholder' | 'signature' | 'name-only' | 'header-only'; }   // illustrative: names a shape, not a document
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
  { src: '@if cond { @badge("a") } @else { @badge("b") }', ctx: S('@state cond = true\n') },
  { src: '@if c { @badge("a") } @else { @badge("b") }', ctx: S('@state c = true\n') },
  { src: '@for i, x in list key=x.id { @badge(x.name) }', ctx: S('@state list = [{id: 1, name: "a"}]\n') },
  { src: '@for i, r in rows key=r[0] { @badge(r[1]) }', ctx: S('@state rows = [["a", "b"]]\n') },
  { src: '@Card2("A") { @badge("a") }', ctx: S('@component Card2(t) {\n  @card(t) {\n    @slot\n  }\n}\n') },
  { src: '@fill(footer) { @badge("a") }', ctx: { pre: '@component Card3(t) {\n  @card(t) {\n    @slot(footer)\n  }\n}\n@Card3("A") {\n  ', post: '\n}' } },
  { src: '@button("Save", click=n++, variant=primary, disabled=cond)', ctx: S('@state n = 0\n@state cond = false\n') },
  { src: '@tabs(bind=tab) { @tab("One") @tab("Two") }', ctx: S('@state tab = "One"\n') },
  { src: '@form(submit=n++, valid=ok, submitText="Save")', ctx: S('@state n = 0\n@state ok = true\n') },
  { src: '@navitem("Home", icon="home", active=cond, click=n++)', ctx: S('@state n = 0\n@state cond = true\n') },
  { src: '@icon(10, 10, "star", 20, color="#e11")', ctx: { pre: '@canvas(100, 50) {\n  ', post: '\n}' } },
  { src: '@polygon([[10,10],[50,10],[30,40]])', ctx: { pre: '@canvas(100, 50) {\n  ', post: '\n}' } },
];
export const FRAG: Frag[] = [
  ...['@name(args)', '@row(args)', '@Name(args)', '@canvas(width, height)', '@icon(x, y, "name", size)', '@name(args) { children }'].map((src) => ({ src, why: 'placeholder' as const })),
  ...['@component', '@module', '@components', '@emit(...)'].map((src) => ({ src, why: 'name-only' as const })),
  ...['@canvas(width, height, padding=16, bg=, grid=)', '@animation(name, duration=) { @keyframe(offset, scale=, dx=) }', '@animation(name, duration)', '@form(submit=, valid=, loading=, submitText=)', '@component Name(param, p2: number = 1, v: binding, act: action)', '@slot(name, required=true, max=1)', '@patch("x", prop=v)', '@fill(row, as=d)', '@fill(name)', '@slider(min,max)', '@state x = v', '@computed y = expr'].map((src) => ({ src, why: 'signature' as const })),
  ...['@for item in list key=item.id'].map((src) => ({ src, why: 'header-only' as const })),
];
export const NEG: Neg[] = [
  { src: '@box { hi }', code: 'unexpected-text' },
  { src: '@badge { … Ok }', code: 'unexpected-text' },
];
