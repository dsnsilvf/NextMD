import { readFileSync, writeFileSync } from 'node:fs';
import { convert } from './check';
let ch = 0, fail = 0;
for (const f of process.argv.slice(2)) {
  const src = readFileSync(f, 'utf8');
  const out = src.replace(/^(```(?:mdx2|nextmd)?\n)([\s\S]*?)(\n```)$/gm, (m, a, body, c) => {
    if (!/^\s*@[A-Za-z]/m.test(body)) return m;
    const r = convert(body);
    if (r.out === body) return m;
    if (!r.ok) { fail++; console.log('FAIL', f, r.why, JSON.stringify(body.slice(0, 50))); return m; }
    ch++; return a + r.out + c;
  });
  if (out !== src) writeFileSync(f, out);
}
console.log('changed', ch, 'failed', fail);
