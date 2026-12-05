/** Prints diagnostics (errors/warnings) of every .mdx2 in a directory using the real host. Usage: npx tsx benchmarks/visual/diag.ts <dir> */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHost } from '@nextmd/host';
const dir = resolve(process.argv[2]!); let bad = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.mdx2')).sort()) {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: readFileSync(join(dir, f), 'utf8') } as never);
  inst.runtime.setSurface({ width: 1200 });
  const d = [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((x: { severity: string }) => x.severity !== 'info');
  if (d.length) bad++; console.log(f.padEnd(28), d.length ? d.map((x: { code: string; message: string }) => `${x.code}: ${x.message}`).join(' | ').slice(0, 300) : 'ok');
}
process.exit(bad ? 1 : 0);
