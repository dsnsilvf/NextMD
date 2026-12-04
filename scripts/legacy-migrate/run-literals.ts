import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { convert } from './check';
import { parse as oldParse } from './parser';

const files: string[] = [];
const walk = (p: string) => { for (const f of readdirSync(p)) { if (['node_modules', 'dist', 'dist-lab', 'legacy-migrate', 'results', 'screenshots'].includes(f)) continue; const q = join(p, f); statSync(q).isDirectory() ? walk(q) : /\.(ts|tsx)$/.test(f) && !/generated/.test(f) && files.push(q); } };
process.argv.slice(2).forEach(walk);

function cook(raw: string, q: string): string | null {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]!;
    if (c === '\\') {
      const n = raw[++i]!;
      if (n === 'n') out += '\n'; else if (n === 't') out += '\t'; else if (n === 'r') out += '\r'; else if (n === 'u' || n === 'x') return null; else if (n === '\n') {} else out += n;
    } else if (q === '`' && c === '$' && raw[i + 1] === '{') return null; else out += c;
  }
  return out;
}
const enc = (s: string, q: string) => q === '`' ? '`' + s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`' : q + s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t').split(q).join('\\' + q) + q;

let total = 0, changed = 0; const failed: string[] = [];
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  let out = '', i = 0, any = false;
  while (i < src.length) {
    const c = src[i]!;
    if (c === '/' && src[i + 1] === '/') { const e = src.indexOf('\n', i); const end = e < 0 ? src.length : e; out += src.slice(i, end); i = end; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? src.length : e + 2; out += src.slice(i, end); i = end; continue; }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; else if (c === '`' && src[j] === '$' && src[j + 1] === '{') { let d = 1; j += 2; while (j < src.length && d) { if (src[j] === '{') d++; else if (src[j] === '}') d--; j++; } continue; } j++; }
      const rawBody = src.slice(i + 1, j);
      const val = cook(rawBody, c);
      if (val !== null && /(^|\n)[ \t]*@[A-Za-z]/.test(val) && (val.includes('\n'))) {
        total++;
        const r = convert(val);
        if (r.out !== val) {
          if (r.ok) { out += enc(r.out, c); changed++; any = true; i = j + 1; continue; }
          failed.push(`${f}: ${r.why}: ${JSON.stringify(val.slice(0, 70))}`);
        }
      }
      out += src.slice(i, j + 1); i = j + 1; continue;
    }
    out += c; i++;
  }
  if (any) writeFileSync(f, out);
}
console.log(`literals considered ${total}, rewritten ${changed}, failed ${failed.length}`);
failed.forEach((x) => console.log('FAIL', x));
