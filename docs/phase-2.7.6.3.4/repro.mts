import { createHost } from '@nextmd/host';
const cases = ['@row(justify=space-between) {\n  @badge("a")\n}', '@state e = "a@b"\n@text(e.contains("@") ? "y" : "n")', '@grid(cols=1, md.cols=2, lg.cols=4) {\n  @card("1")\n}', '@badge("x", color=blue)\n@badge("y", color=blue)'];
for (const s of cases) { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: s } as never); i.runtime.setSurface({ width: 1200 }); const r = i.runtime.render();
  const f = (d: any) => `${d.severity}:${d.code} @${d.span?.start?.line}:${d.span?.start?.col}-${d.span?.end?.line}:${d.span?.end?.col} phase=${d.phase} hint=${d.hint ? 'Y' : '-'} msg=${String(d.message).slice(0, 50)}`;
  console.log('---', JSON.stringify(s)); console.log(' create:', i.diagnostics.filter((d: any) => d.severity !== 'info').map(f)); console.log(' render:', r.diagnostics.filter((d: any) => d.severity !== 'info').map(f)); }
process.exit(0);
