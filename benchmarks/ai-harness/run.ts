/** Offline-verified harness: validates generated NextMD documents mechanically. Never calls a model unless a provider module is passed explicitly. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

export interface Provider { complete(prompt: string): Promise<{ text: string; inputTokens: number; outputTokens: number }> }
export interface Check { ok: boolean; errors: string[]; missing: string[] }
const ROOT = join(import.meta.dirname, '..', 'expressiveness');

/** Mechanical validation of one NextMD solution against a scenario manifest. */
export function checkNextMD(source: string, requiredText: string[]): Check {
  const host = createHost({ security: { profile: 'trusted' } } as never); const inst = host.create({ source } as never);
  inst.runtime.setSurface({ width: 1200 });
  const diags = [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((d) => d.severity === 'error');
  const text = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime }));   // what the user would get: rendered text and accessible names
  return { ok: diags.length === 0 && requiredText.every((t) => text.includes(t)), errors: diags.map((d) => `${d.code}: ${d.message}`), missing: requiredText.filter((t) => !text.includes(t)) };
}
/** Reference gaps found by this harness (recorded, not hidden). */
const KNOWN: Record<string, string> = {
  B06: 'the pagination component labels itself in Portuguese ("Paginação"), so the required English text "Page" is absent; default UI strings are not localizable yet.',
  B10: 'Save / Cancel live inside a closed modal: a static render cannot see them (harness limitation: interaction-dependent text needs a browser pass).',
};
export const scenarios = () => readdirSync(join(ROOT, 'scenarios')).filter((d) => /^B\d\d$/.test(d)).map((id) => ({ id, ...JSON.parse(readFileSync(join(ROOT, 'scenarios', id, 'manifest.json'), 'utf8')) as { requiredText: string[]; title: string } }));

if (process.argv[1]?.endsWith('run.ts')) {
  if (!process.argv.includes('--dry-run')) { console.error('Refusing to run without --dry-run: calling a model needs the owner\'s authorization (see README).'); process.exit(2); }
  let bad = 0;
  for (const s of scenarios()) {
    const f = join(ROOT, 'implementations/nextmd', s.id, 'main.mdx2'); if (!existsSync(f)) { console.log(`${s.id} SKIP (no reference)`); continue; }
    const good = checkNextMD(readFileSync(f, 'utf8'), s.requiredText ?? []); const broken = checkNextMD('@card(widht=1\n', s.requiredText ?? []);
    console.log(`${s.id} reference ${good.ok ? 'PASS' : 'FAIL ' + [...good.errors, ...good.missing].slice(0, 3).join('; ')} | broken document ${broken.ok ? 'WRONGLY PASSED' : 'rejected'}`);
    if ((!good.ok && !KNOWN[s.id]) || broken.ok) bad++;
    if (!good.ok && KNOWN[s.id]) console.log(`   known gap: ${KNOWN[s.id]}`);
  }
  process.exit(bad ? 1 : 0);
}
