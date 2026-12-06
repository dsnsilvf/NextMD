// Phase 2.7.6.3.2.2 — probe run on BOTH trees (git worktree of 75e7df1 = before the enum conversions, and the current tree). Output: one JSON line (prefixed JSON) of resolved prop values. Read-only.
import { createHost } from '@nextmd/host';
const T: Array<[string, string, string, string[]]> = [   // component, prop, template, values
  ['navigation', 'direction', '@navigation(direction=V) {\n  @navitem("A", click=n++)\n}', ['column', 'row']],
  ['sidebar', 'side', '@shell {\n  @sidebar(side=V) {\n    A\n  }\n  @main {\n    B\n  }\n}', ['left', 'right']],
  ['splitpane', 'direction', '@splitpane(direction=V, height=200) {\n  A\n  B\n}', ['row', 'column']],
  ['scrollarea', 'direction', '@scrollarea(direction=V, height=100) {\n  A\n}', ['y', 'x', 'both']],
  ...['bar', 'line', 'area', 'donut', 'pie', 'scatter', 'radar'].map((k) => [`chart.${k}`, 'format', `@chart.${k}(format=V) {\n  A: 1\n  B: 2\n}`, ['number', 'currency', 'percent']] as [string, string, string, string[]]),
  ['chart.gauge', 'format', '@chart.gauge(value=50, format=V)', ['number', 'currency', 'percent']],
];
const find = (ns: any[], name: string): any => { for (const n of ns) { if (n.type === 'element' && n.name === name) return n; const c = n.children && find(n.children, name); if (c) return c; } };
const run = (src: string, comp: string, prop: string) => { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); i.runtime.setSurface({ width: 1200 }); const r: any = i.runtime.render();
  const n = find(r.nodes, comp); const d = [...i.diagnostics, ...r.diagnostics].filter((x: any) => x.severity !== 'info').map((x: any) => x.code); return `${JSON.stringify(n?.props?.[prop])}${d.length ? ' !' + [...new Set(d)].join(',') : ''}`; };
const out: Record<string, string> = {};
for (const [comp, prop, tpl, values] of T) for (const v of values) {
  const other = values.find((x) => x !== v)!;
  const pre = `@state n = 0\n@state ${v} = "${other}"\n`;                           // a state named like the value, holding ANOTHER value
  const doc = (arg: string) => pre + tpl.replace('V', arg);
  out[`${comp}.${prop} state "${v}"="${other}" | bare ${v}`] = run(doc(v), comp, prop);
  out[`${comp}.${prop} state "${v}"="${other}" | quoted "${v}"`] = run(doc(`"${v}"`), comp, prop);
  out[`${comp}.${prop} state "${v}"="${other}" | (${v})`] = run(doc(`(${v})`), comp, prop);
  out[`${comp}.${prop} state "${v}"="${other}" | ${v} + ""`] = run(doc(`${v} + ""`), comp, prop);
  out[`${comp}.${prop} state "${v}"="${other}" | ${v} ?? "${v}"`] = run(doc(`${v} ?? "${v}"`), comp, prop);
  out[`${comp}.${prop} no state | bare ${v}`] = run(`@state n = 0\n` + tpl.replace('V', v), comp, prop);
}
console.log('JSON' + JSON.stringify(out)); process.exit(0);
