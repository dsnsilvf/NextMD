// Compact component signatures from docs/components.md (required props marked !). Usage: node sig.mjs @card @button ...
import { readFileSync } from 'node:fs';
const t = readFileSync(new URL('../../../docs/components.md', import.meta.url), 'utf8'); const want = process.argv.slice(2);
for (const p of t.split(/\n### /)) { const n = p.split('\n')[0].replace(/`/g, ''); if (!want.includes(n)) continue;
  const rows = [...p.matchAll(/^\| `(\w+)` (\*\*\\\*\*\*)? ?(\*\(named\)\*)? ?\| ([^|]*) \| ([^|]*) \|/gm)].filter((r) => r[1] !== 'id').map((r) => (r[2] ? '!' : '') + r[1] + (r[3] ? '*' : '') + ':' + r[4].trim().slice(0, 14) + (r[5].trim() ? '=' + r[5].trim().replace(/`/g, '') : ''));
  const body = /Body: \*\*(\w+)/.exec(p); console.log(n, body ? `[body:${body[1]}]` : '', rows.join(' | ')); }
