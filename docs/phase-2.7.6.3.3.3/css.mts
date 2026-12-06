/** Guest CSS composition (what Vite/Tailwind emit for the sandbox shell). Read-only. */
import { gzipSync } from 'node:zlib'; import { buildGuestFull } from '../../scripts/build-guest';
const { css } = await buildGuestFull(); const gz = (s: string) => gzipSync(s).length;
const parts: Record<string, string> = { '@property': '', '@keyframes': '', '@layer-theme-vars': '', '.nmd-*': '', 'tailwind utilities (other .class)': '', 'other': '' };
// split top level by braces depth
const rules: string[] = []; let d = 0, cur = ''; for (const ch of css) { cur += ch; if (ch === '{') d++; else if (ch === '}') { d--; if (d === 0) { rules.push(cur); cur = ''; } } } if (cur.trim()) rules.push(cur);
for (const r of rules) { const k = r.startsWith('@property') ? '@property' : r.startsWith('@keyframes') ? '@keyframes' : /^@layer theme|^:root,:host/.test(r) ? '@layer-theme-vars' : /^\.nmd-|^\.nmd/.test(r) || r.includes('.nmd-') ? '.nmd-*' : /^\./.test(r) ? 'tailwind utilities (other .class)' : 'other'; parts[k] += r; }
console.log('total raw', css.length, 'gz', gz(css), 'rules', rules.length);
for (const [k, v] of Object.entries(parts)) console.log(k.padEnd(36), String(v.length).padStart(6), 'raw  gz', gz(v));
console.log('@property count', (css.match(/@property/g) ?? []).length, '| --tw- vars', new Set(css.match(/--tw-[a-z-]+/g)).size, '| @media', (css.match(/@media/g) ?? []).length, '| @supports', (css.match(/@supports/g) ?? []).length, '| @layer', (css.match(/@layer/g) ?? []).length);
process.exit(0);
