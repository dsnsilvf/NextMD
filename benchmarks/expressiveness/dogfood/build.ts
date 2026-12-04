// Dogfood build: embeds the page's own source in the "View page source" modal (text generation only), bundles host.tsx with esbuild, compiles the renderer CSS like the guest bundle does.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { build } from 'esbuild'; import { buildGuestFull } from '../../../scripts/build-guest';
const raw = readFileSync(new URL('./site.mdx2', import.meta.url), 'utf8');
const fence = ['~~~~', ...raw.split('\n').filter((l, i, a) => !(i === a.length - 1 && l === '')).map((l) => (l.trim() === '@source' ? '' : l)), '~~~~'].map((l) => '      ' + l).join('\n');
writeFileSync(new URL('./site.generated.mdx2', import.meta.url), raw.replace(/^ {6}@source$/m, fence));
mkdirSync(new URL('./dist', import.meta.url), { recursive: true });
await build({ entryPoints: [new URL('./host.tsx', import.meta.url).pathname], bundle: true, outfile: new URL('./dist/app.js', import.meta.url).pathname, minify: true, jsx: 'automatic', loader: { '.mdx2': 'text', '.nmdtheme': 'text' }, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error' });
const { css } = await buildGuestFull(); writeFileSync(new URL('./dist/styles.css', import.meta.url), css);
writeFileSync(new URL('./dist/index.html', import.meta.url), '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NextMD (dogfood)</title><link rel="stylesheet" href="styles.css"><body style="margin:0"><div id="root"></div><script src="app.js"></script>');
console.log('dogfood built'); process.exit(0);
