// Builds every baseline implementation into <impl>/<scenario>/dist (static html/css/js/svg). NextMD sources are rendered by the real runtime (shoot.ts), not built here.
// Usage: node scripts/build.mjs [scenario|all]
import { readdirSync, existsSync, mkdirSync, copyFileSync, rmSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const ROOT = resolve(import.meta.dirname, '..'); const only = process.argv[2] ?? 'all';
const { build } = createRequire(resolve(ROOT, '../../package.json'))('esbuild');
const TW = join(ROOT, 'node_modules/.bin/tailwindcss');
const BOOT = join(ROOT, 'node_modules/bootstrap/dist/css/bootstrap.min.css');
const log = [];
for (const tech of ['html-css', 'tailwind', 'bootstrap', 'react-tailwind', 'react-css']) {
  const tdir = join(ROOT, 'implementations', tech); if (!existsSync(tdir)) continue;
  for (const sc of readdirSync(tdir).filter((d) => /^B\d\d/.test(d) && (only === 'all' || d === only))) {
    const src = join(tdir, sc), dist = join(src, 'dist'); rmSync(dist, { recursive: true, force: true }); mkdirSync(dist, { recursive: true });
    for (const f of readdirSync(src)) if (statSync(join(src, f)).isFile() && /\.(html|css|svg|png)$/.test(f)) copyFileSync(join(src, f), join(dist, f));
    copyFileSync(join(ROOT, 'scenarios/icons.svg'), join(dist, 'icons.svg'));
    if (existsSync(join(ROOT, 'scenarios/assets'))) for (const f of readdirSync(join(ROOT, 'scenarios/assets'))) copyFileSync(join(ROOT, 'scenarios/assets', f), join(dist, f));
    const app = ['App.jsx', 'main.jsx'].find((f) => existsSync(join(src, f)));
    if (app) await build({ entryPoints: [join(src, app)], bundle: true, outfile: join(dist, 'app.js'), minify: true, jsx: 'automatic', loader: { '.css': 'empty' }, nodePaths: [resolve(ROOT, '../../node_modules')], define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error' });
    if (tech.includes('tailwind')) {
      const inp = join(dist, '_in.css'); writeFileSync(inp, `@import "tailwindcss";\n@source "${src}";\n${existsSync(join(src, 'theme.css')) ? readFileSync(join(src, 'theme.css'), 'utf8') : ''}`);
      execFileSync(TW, ['-i', inp, '-o', join(dist, 'out.css'), '--minify'], { stdio: 'pipe', cwd: ROOT }); rmSync(inp);
    } else if (tech === 'react-css' && existsSync(join(src, 'styles.css'))) { copyFileSync(join(src, 'styles.css'), join(dist, 'out.css')); }
    if (tech === 'bootstrap') copyFileSync(BOOT, join(dist, 'bootstrap.min.css'));
    log.push(`${tech}/${sc}`);
  }
}
console.log('built', log.length, log.join(' '));
