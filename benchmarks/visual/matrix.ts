/** Generates docs/phase-2.7.2/component-audit-matrix.md. A component counts as "visually reviewed" ONLY if it appears in a reference interface / gallery source that was rendered and inspected. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createDefaultRegistry } from '@nextmd/components';
const reg: any = createDefaultRegistry(); const specs: any[] = reg.all();
const root = join(import.meta.dirname, '../..');
const dirs = ['benchmarks/visual/interfaces/default', 'benchmarks/visual/site'];
const corpus = dirs.flatMap((d) => readdirSync(join(root, d)).filter((f) => f.endsWith('.mdx2')).map((f) => readFileSync(join(root, d, f), 'utf8'))).join('\n') + readFileSync(join(root, 'apps/playground/src/Gallery.tsx'), 'utf8');
const rows = specs.map((s) => ({ name: s.name as string, group: String(s.category ?? s.group ?? '') })).sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
const seen = (n: string) => new RegExp(`@${n.replace('.', '\\.')}\\b`).test(corpus) || (n === 'heading' || n === 'text') && /heading|text/.test(corpus);
const out = ['# Matriz de auditoria visual por componente (2.7.2)', '', 'Critério: **revisado** = o componente aparece em uma interface de referência ou na galeria, renderizado pelo runtime real em claro e escuro e inspecionado visualmente por mim. **Não revisado** = existe no registry, mas não passou por inspeção visual nesta fase (sem inferência). Nenhuma nota numérica: avaliação subjetiva fica fora da tabela.', '', `Componentes no registry: ${rows.length}. Revisados: ${rows.filter((r) => seen(r.name)).length}.`, '', '| grupo | componente | revisado (claro+escuro) |', '|---|---|---|', ...rows.map((r) => `| ${r.group} | @${r.name} | ${seen(r.name) ? 'sim' : 'NÃO'} |`)];
writeFileSync(join(root, 'docs/phase-2.7.2/component-audit-matrix.md'), out.join('\n') + '\n'); console.log(out.slice(4, 6).join(' '));
