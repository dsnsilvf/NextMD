// Iterative-editing benchmark on B03: three equivalent edit requests applied as MINIMAL text edits to each technology's source; cost = tokens of the changed lines (unified diff) vs. full regeneration (all source tokens).
// E1 palette: accent #6366f1 -> #10b981.  E2 add a fifth metric card (Refunds, $1,120, +0.9%).  E3 remove the "Billing" navigation item.
// An AI emitting a patch pays about the diff tokens (plus locating context, NOT counted here); regeneration pays the full file. Validity after edit is checked by re-rendering (see edits-validate in report).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { join } from 'node:path';
const o200k = createRequire(new URL('../../../package.json', import.meta.url))('gpt-tokenizer/encoding/o200k_base'); const tok = (s) => o200k.encode(s).length;
const D = (t) => join('implementations', t, 'B03'); const read = (t, f) => readFileSync(join(D(t), f), 'utf8');
const files = { 'html-css': ['index.html'], tailwind: ['index.html', 'theme.css'], bootstrap: ['index.html'], 'react-tailwind': ['App.jsx', 'theme.css', '../../../scenarios/B03/data.json'], 'react-css': ['App.jsx', 'styles.css', '../../../scenarios/B03/data.json'], nextmd: ['main.mdx2'] };
const ICON = (n, c) => `<svg class="${c}"><use href="icons.svg#${n}"/></svg>`;
const ops = {
  E1: (t, f, s) => s.replaceAll('#6366f1', '#10b981').replaceAll('--color-accent:#6366f1', '--color-accent:#10b981'),
  E2: (t, f, s) => {
    if (t === 'html-css') return s.replace('</section>\n<section class="panel"><h2>Revenue', `<div class="panel m"><div class="top">Refunds${ICON('arrow', 'i')}</div><div class="v">$1,120</div><div class="d">▲ +0.9%</div></div></section>\n<section class="panel"><h2>Revenue`);
    if (t === 'tailwind') return s.replace('</section>\n<section class="rounded-xl', `<div class="rounded-xl border border-line bg-panel p-4"><div class="flex justify-between text-muted">Refunds${ICON('arrow', 'size-[18px] flex-none')}</div><div class="my-1.5 text-[26px] font-bold">$1,120</div><div class="text-xs font-semibold text-ok">▲ +0.9%</div></div></section>\n<section class="rounded-xl`);
    if (t === 'bootstrap') return s.replace('</div>\n<section class="nx-panel p-3 mb-3">', `<div class="col-12 col-sm-6 col-xl-3"><div class="nx-panel p-3 h-100"><div class="d-flex justify-content-between text-secondary">Refunds${ICON('arrow', 'nx-i')}</div><div class="fs-3 fw-bold my-1">$1,120</div><div class="small fw-semibold" style="color:#22c55e">▲ +0.9%</div></div></div></div>\n<section class="nx-panel p-3 mb-3">`);
    if (f.endsWith('data.json')) return s.replace('["Active sessions", "1,024", "+18.6%", "globe"]', '["Active sessions", "1,024", "+18.6%", "globe"], ["Refunds", "$1,120", "+0.9%", "arrow"]');
    if (t === 'nextmd') return s.replace('        @metric("Active sessions", "1,024", trend="+18.6%")\n', '        @metric("Active sessions", "1,024", trend="+18.6%")\n      @card(style=panel)\n        @metric("Refunds", "$1,120", trend="+0.9%")\n');
    return s;
  },
  E3: (t, f, s) => {
    if (['html-css', 'tailwind', 'bootstrap'].includes(t)) return s.replace(/<a [^>]*>(?:(?!<\/a>).)*?Billing<\/a>/, '');
    if (f.endsWith('data.json')) return s.replace(' ["database", "Billing"],', '');
    if (t === 'nextmd') return s.replace('      @navitem("Billing", icon="database")\n', '');
    return s;
  },
};
const rows = [];
for (const [t, fs] of Object.entries(files)) {
  const full = fs.reduce((a, f) => a + tok(read(t, f)), 0);
  for (const [op, fn] of Object.entries(ops)) {
    let changedFiles = 0, diffTok = 0, changedLines = 0, applied = false;
    for (const f of fs) { const a = read(t, f), b = fn(t, f, a); if (a === b) continue; applied = true; changedFiles++; writeFileSync('/tmp/_a', a); writeFileSync('/tmp/_b', b);
      let out = ''; try { out = execFileSync('diff', ['-U0', '/tmp/_a', '/tmp/_b'], { encoding: 'utf8' }); } catch (e) { out = e.stdout; }
      const ch = out.split('\n').filter((l) => /^[+-][^+-]/.test(l) || /^[+-]$/.test(l)); changedLines += ch.length; diffTok += tok(ch.join('\n')); }
    rows.push({ tech: t, edit: op, applied, changedFiles, changedLines, diffTokens: diffTok, regenTokens: full, ratioPct: applied ? +(100 * diffTok / full).toFixed(1) : null });
  }
}
mkdirSync('results', { recursive: true }); writeFileSync('results/edits.json', JSON.stringify(rows, null, 1));
writeFileSync('results/edits.csv', 'tech,edit,applied,files,lines,diff_tokens_o200k,regen_tokens_o200k\n' + rows.map((r) => [r.tech, r.edit, r.applied, r.changedFiles, r.changedLines, r.diffTokens, r.regenTokens].join(',')).join('\n') + '\n');
for (const r of rows) console.log(r.tech.padEnd(14), r.edit, r.applied ? `files=${r.changedFiles} lines=${r.changedLines} diffTok=${String(r.diffTokens).padStart(4)} regenTok=${r.regenTokens}` : 'NOT APPLIED (edit pattern did not match)');
