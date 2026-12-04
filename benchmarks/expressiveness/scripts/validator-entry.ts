// Standalone validator for the independent AI package: node validate.cjs file.mdx2 [--surface-width=1440]  -> JSON {ok, diagnostics[], renders, textLength}
import { readFileSync } from 'node:fs'; import { createHost } from '@nextmd/host'; import { NextMDView } from '@nextmd/renderer-react'; import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server';
const file = process.argv[2]; if (!file) { console.error('usage: node validate.cjs <file.mdx2> [--surface-width=N]'); process.exit(2); }
const w = Number(/--surface-width=(\d+)/.exec(process.argv.join(' '))?.[1] ?? 1440); const host: any = createHost({ security: { profile: 'trusted' } } as never); const sf = host.createSurface({ type: 'application' }); sf.resize(w, 900);
const inst = host.create({ source: readFileSync(file, 'utf8'), mode: 'tolerant', surface: sf }); const html = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime, allowUnisolated: true } as never));
const diagnostics = (inst.diagnostics ?? []).map((d: any) => ({ severity: d.severity, code: d.code, message: d.message, line: d.span?.line }));
const bad = /Unknown component|No renderer/.test(html); const errors = diagnostics.filter((d: any) => d.severity === 'error').length;
console.log(JSON.stringify({ ok: errors === 0 && !bad && html.length > 50, errors, warnings: diagnostics.filter((d: any) => d.severity === 'warning').length, unknownComponent: bad, diagnostics, textLength: html.replace(/<[^>]+>/g, '').length }, null, 1)); process.exit(errors === 0 && !bad ? 0 : 1);
