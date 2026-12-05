import { readFileSync, readdirSync } from 'node:fs';
import { createHost } from '@nextmd/host';
const dir = process.argv[2]!;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.mdx2'))) {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: readFileSync(dir + '/' + f, 'utf8') } as never);
  inst.runtime.setSurface({ width: 1200 });
  const d = [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((x) => x.severity !== 'info');
  console.log(f, d.length, d.map((x) => x.code + ':' + x.message).slice(0, 8).join(' | '));
}
