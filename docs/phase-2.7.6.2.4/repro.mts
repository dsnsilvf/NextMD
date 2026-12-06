/** Phase 2.7.6.2.4 — reproduction of the diagnostic/hint findings (read-only). Usage: npx tsx docs/phase-2.7.6.2.4/repro.mts [out.json] */
import { writeFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';
export const PROBES: Array<[string, string]> = [
  ['polygon-string', '@canvas(100, 100) {\n  @polygon("10,10 50,10 30,40", fill="#e11")\n}'],
  ['polygon-string-named', '@canvas(100, 100) {\n  @polygon(points="10,10 50,10 30,40", fill="#e11")\n}'],
  ['polygon-flat-numbers', '@canvas(100, 100) {\n  @polygon([10, 10, 50, 10, 30, 40], fill="#e11")\n}'],
  ['polygon-short-pair', '@canvas(100, 100) {\n  @polygon([[10, 10], [50], [30, 40]], fill="#e11")\n}'],
  ['polygon-two-points', '@canvas(100, 100) {\n  @polygon([[10, 10], [50, 10]], fill="#e11")\n}'],
  ['polygon-objects', '@canvas(100, 100) {\n  @polygon([{x: 10, y: 10}, {x: 50, y: 10}, {x: 30, y: 40}], fill="#e11")\n}'],
  ['polygon-valid', '@canvas(100, 100) {\n  @polygon([[10, 10], [50, 10], [30, 40]], fill="#e11")\n}'],
  ['invalid-child-shell', '@shell {\n  @row {\n    x\n  }\n}'],
  ['invalid-child-style', '@style(a) {\n  @style(b) {\n    bg: "#fff"\n  }\n}'],
  ['bind-not-state', '@input("A", bind=draft)'],
  ['bind-param', '@component P(email) {\n  @input("E", bind=email)\n}\n@P("a")'],
  ['font-stack', '@text("hi", font="Georgia, serif")'],
  ['flex-none', '@box(flex=none) {\n  x\n}'],
  ['space-between', '@row(justify=space-between) {\n  @badge("a")\n}'],
  ['text-bold', '@text("hi", bold=true)'],
  ['text-colour', '@text("hi", colour="red")'],
  ['canvas-w-full', '@canvas(width=640, height=400, w="full") {\n  @rect(0, 0, 10, 10)\n}'],
  ['standalone-hover', '@hover {\n  bg: "#eee"\n}'],
  ['standalone-variant', '@variant(button.danger) {\n  bg: "#e11"\n}'],
  ['hover-in-box', '@box {\n  @hover {\n    bg: "#eee"\n  }\n}'],
  ['state-not-top', '@box {\n  @state x = 1\n}'],
  ['theme-font', '@theme(a) {\n  font: "Georgia, serif"\n}'],
  ['use-local', '@component T(l) {\n  @badge(l)\n}\n@use T("a")'],
  ['unknown-prop-box', '@box(bgcolor="red") {\n  x\n}'],
  ['unknown-prop-rect', '@canvas(50, 50) {\n  @rect(0, 0, 10, 10, bgg="#e11")\n}'],
  ['unknown-prop-circle-bg', '@canvas(50, 50) {\n  @circle(5, 5, 3, bg="#e11")\n}'],
  ['unknown-prop-chart', '@chart.bar(curv=true) {\n  A: 1\n}'],
  ['unknown-prop-fill-typo', '@canvas(50, 50) {\n  @rect(0, 0, 10, 10, fil="#e11")\n}'],
  ['unknown-component', '@bagde("x")'],
  ['unknown-component-canvas-in-flow', '@circle(1, 1, 1)'],
  ['unknown-method', '@state e = "a"\n@text(e.contains("a") ? "y" : "n")'],
  ['unknown-method-list', '@state l = [1]\n@text(l.push(2))'],
  ['unknown-function', '@text(lenght("a"))'],
  ['unknown-var', '@state count = 0\n@text(cuont)'],
  ['unknown-enum', '@button("a", variant=primry)'],
  ['unknown-theme', '@useTheme("nope")'],
  ['bad-key', '@state l = [1]\n@for x in l key=x.id {\n  @badge(x)\n}'],
];
const hostFor = () => createHost({ security: { profile: 'trusted' } } as never);
export const judge = (src: string) => { const i = hostFor().create({ source: src } as never); i.runtime.setSurface({ width: 1200 }); i.runtime.render(); const d = [...i.diagnostics]; const seen = new Set<string>(); const out = d.filter((x: any) => { const k = `${x.code}|${x.message}|${x.span?.start?.line}:${x.span?.start?.col}`; if (seen.has(k)) return false; seen.add(k); return true; }).map((x: any) => ({ sev: x.severity as string, code: x.code as string, msg: String(x.message), hint: x.hint as string | undefined, at: x.span ? `${x.span.start.line}:${x.span.start.col}-${x.span.end.line}:${x.span.end.col}` : null })); i.runtime.destroy?.(); return out; };
if (process.argv[1]?.endsWith('repro.mts')) {
  const res: Record<string, any> = {}; for (const [id, src] of PROBES) { res[id] = { src, diags: judge(src) }; console.log(`## ${id}`); for (const d of res[id].diags) console.log(`  ${d.sev}:${d.code} @${d.at} ${d.msg.slice(0, 130)}${d.hint ? `\n      → ${d.hint.slice(0, 150)}` : '  [NO HINT]'}`); if (!res[id].diags.length) console.log('  (clean)'); }
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(res, null, 1)); process.exit(0);
}
