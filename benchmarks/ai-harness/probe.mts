import { createHost } from '@nextmd/host';
const run = (s: string) => { const h = createHost({ security: { profile: 'trusted' } } as never); const i = h.create({ source: s } as never); i.runtime.setSurface({ width: 800 }); return [...i.diagnostics, ...i.runtime.render().diagnostics].map((d: any) => `${d.severity}:${d.code}: ${d.message}`); };
console.log(JSON.stringify(run('@theme(b) {\n  primary: "#0ea5e9"\n  @style(panel) {\n    bg: "#f1f5f9"\n  }\n}\n@useTheme("b")\n@box(style=panel) {\n  @text("x")\n}')));
console.log(JSON.stringify(run('@theme(b) {\n  primary: "#0ea5e9"\n  @style(panel) { bg: "#f1f5f9" }\n}\n@useTheme("b")')));
console.log(JSON.stringify(run('@theme(b) {\n  primary: "#0ea5e9"\n  @style(panel) {\n    bg: "#f1f5f9", rounded: 8\n  }\n}\n@useTheme("b")')));
