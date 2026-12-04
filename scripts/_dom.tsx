import { renderToStaticMarkup } from 'react-dom/server';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { NextMDView } from '@nextmd/renderer-react';
const reg = createDefaultRegistry();
for (const src of process.argv.slice(2)) {
  const c = compile(src, reg); const rt = createRuntime(c.document, reg);
  console.log(c.diagnostics.map(d=>d.message), '\n', renderToStaticMarkup(<NextMDView runtime={rt} />), '\n');
}
