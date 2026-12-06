/** Phase 2.7.6.3.3.1 — what the CURRENT runtime does with a bare word, per prop kind and per collision. Read-only. Output: docs/phase-2.7.6.3.3.1/data/probe.json */
import { writeFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';
const find = (ns: any[], name: string): any => { for (const n of ns) { if (n.type === 'element' && n.name === name) return n; const c = n.children && find(n.children, name); if (c) return c; } };
const run = (src: string, comp: string, prop: string, text = false) => { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); i.runtime.setSurface({ width: 1200 }); const r: any = i.runtime.render();
  const n = find(r.nodes, comp); const d = [...i.diagnostics, ...r.diagnostics].filter((x: any) => x.severity !== 'info').map((x: any) => x.code); const info = [...i.diagnostics, ...r.diagnostics].filter((x: any) => x.severity === 'info').map((x: any) => x.code);
  const sx = n?.sx ? Object.values(n.sx.self ?? {}) : []; const val = text ? JSON.stringify(n?.props?.[prop] ?? n?.children?.[0]?.text ?? n?.text) : JSON.stringify(n?.props?.[prop] ?? (sx.length ? sx : undefined)); return `${val}${d.length ? ' !' + [...new Set(d)].join(',') : ''}${info.length ? ' i:' + [...new Set(info)].join(',') : ''}`; };
// [label, source, component, prop]
const T: Array<[string, string, string, string]> = [
  ['enum, value, no var            ', '@input("L", type=email)', 'input', 'type'],
  ['enum, value, STATE same name   ', '@state email = "x"\n@input("L", type=email)', 'input', 'type'],
  ['enum, value, quoted, STATE     ', '@state email = "x"\n@input("L", type="email")', 'input', 'type'],
  ['enum, value, expr email+""     ', '@state email = "text"\n@input("L", type=email + "")', 'input', 'type'],
  ['enum, non-value, STATE         ', '@state kind = "password"\n@input("L", type=kind)', 'input', 'type'],
  ['enum, non-value, no var        ', '@input("L", type=bogus)', 'input', 'type'],
  ['enum, value, @for var same name', '@state xs = ["a"]\n@for email in xs {\n  @input("L", type=email)\n}', 'input', 'type'],
  ['variant, builtin, no var       ', '@button("B", variant=primary)', 'button', 'variant'],
  ['variant, builtin, STATE same   ', '@state primary = "danger"\n@button("B", variant=primary)', 'button', 'variant'],
  ['variant, STATE other name      ', '@state v = "danger"\n@button("B", variant=v)', 'button', 'variant'],
  ['style(justify) value, no var   ', '@row(justify=between) {\n  A\n}', 'row', 'justify'],
  ['style(justify) value, STATE    ', '@state between = "center"\n@row(justify=between) {\n  A\n}', 'row', 'justify'],
  ['style(justify) STATE other     ', '@state j = "center"\n@row(justify=j) {\n  A\n}', 'row', 'justify'],
  ['style(bg) palette, no var      ', '@box(bg=indigo) {\n  A\n}', 'box', 'bg'],
  ['style(bg) palette, STATE       ', '@state indigo = "#f00"\n@box(bg=indigo) {\n  A\n}', 'box', 'bg'],
  ['color(prop) palette, no var    ', '@badge("x", color=green)', 'badge', 'color'],
  ['color(prop) palette, STATE     ', '@state green = "red"\n@badge("x", color=green)', 'badge', 'color'],
  ['text, undeclared word          ', '@badge(Hello)', 'badge', 'text'],
  ['text, STATE same name          ', '@state Hello = "World"\n@badge(Hello)', 'badge', 'text'],
  ['text, undeclared, typo of STATE', '@state total = 5\n@badge(totl)', 'badge', 'text'],
  ['text, global function name     ', '@badge(upper)', 'badge', 'text'],
  ['text, STATE named like function', '@state upper = "UP"\n@badge(upper)', 'badge', 'text'],
  ['text, STATE named sum, in {{}} ', '@state sum = 3\n{{ sum }}', 'text', 'text'],
  ['number prop, undeclared word   ', '@box(pad=big) {\n  A\n}', 'box', 'pad'],
  ['number prop, STATE             ', '@state p = 4\n@box(pad=p) {\n  A\n}', 'box', 'pad'],
  ['expr: bare undeclared in {{}}  ', 'Hello {{ nope }}', 'text', 'text'],
  ['expr: STATE named `round`      ', '@state round = 2\n@badge(round + 1)', 'badge', 'text'],
  ['expr: STATE named `sum` call   ', '@state sum = 2\n@badge(sum([1,2]))', 'badge', 'text'],
  ['@state named like enum value in expr', '@state email = "e"\n@badge(email)', 'badge', 'text'],
  ['variant, STATE holding custom   ', '@variant(button.chip) {\n  bg: "#eee"\n}\n@state primary = "chip"\n@button("B", variant=primary)', 'button', 'variant'],
  ['theme config value bare        ', '@theme(t) {\n  primary: indigo\n}\n@useTheme("t")\n@badge("x")', 'badge', 'text'],
];
const out: Record<string, string> = {}; for (const [l, s, c, p] of T) { try { out[l] = run(s, c, p, p === 'text'); } catch (e) { out[l] = 'THROW ' + String(e).slice(0, 80); } }
writeFileSync('docs/phase-2.7.6.3.3.1/data/probe.json', JSON.stringify(out, null, 1)); for (const [k, v] of Object.entries(out)) console.log(k, '→', v); process.exit(0);
