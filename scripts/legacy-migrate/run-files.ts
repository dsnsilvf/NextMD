import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { convert } from './check';
const roots = process.argv.slice(2);
const files: string[] = [];
const walk = (p: string) => { for (const f of readdirSync(p)) { if (f === 'node_modules' || f === 'dist') continue; const q = join(p, f); statSync(q).isDirectory() ? walk(q) : /\.(mdx2|nmdtheme)$/.test(f) && files.push(q); } };
roots.forEach(walk);
let ok = 0;
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const r = convert(src);
  if (r.ok) { writeFileSync(f, r.out); ok++; } else console.log('FAIL', f, r.why);
}
console.log(`${ok}/${files.length} migrated`);
