/** Phase 2.7.3: builds docs/phase-2.7.3/component-audit-matrix.md from the registry + audit manifest + the sheets that were actually inspected by a human/agent.
 *  Usage: npx tsx benchmarks/visual/matrix273.ts  (inspection facts are declared below; nothing is inferred) */
import { createDefaultRegistry } from '@nextmd/components';
import { readFileSync, writeFileSync } from 'node:fs';
const reg: any = createDefaultRegistry();
const man: { category: string; name: string }[] = JSON.parse(readFileSync('docs/phase-2.7.3/audit2/manifest.json', 'utf8'));
const NONVISUAL: Record<string, string> = { Logic: 'declarative logic, renders nothing', Style: 'style declarations (@hover, @focus…): no box of their own', Theme: 'theme tokens: validated by theme tests and the theme gallery', Security: 'permission declarations: no visual output', Time: 'timer: no visual output' };
// sheets whose pictures were actually looked at (light + dark): category -> sheet numbers
const SEEN: Record<string, number[]> = { Buttons: [1, 2], Controls: [1, 2, 3], Forms: [1, 2], Feedback: [1, 2, 3], Navigation: [1, 2], Overlay: [1], Data: [1, 2, 3], Visualization: [1, 2, 3], Interface: [1, 2, 3, 4], Layout: [1], Drawing: [1] };
const FIND: Record<string, [string, string]> = {
  input: ['border 1.7:1 → 3.4:1 (light) / 3.9:1 (dark)', 'fixed'], textarea: ['same border fix', 'fixed'], checkbox: ['border now ≥3:1 via --nmd-input', 'fixed'], radio: ['same', 'fixed'], switch: ['off-track now --nmd-input (≥3:1)', 'fixed'],
  slider: ['native range with misaligned thumb → custom ARIA slider (keyboard, pointer, min/max/step, readonly); vertical not supported', 'fixed (vertical pending)'], rangeslider: ['two stacked native ranges → one custom two-handle slider; handles cannot cross', 'fixed (vertical pending)'],
  select: ['native menu/arrow → custom button+listbox (keyboard, typeahead, Esc/Tab/outside, disabled options, text-only); placeholder prop added', 'fixed'],
  combobox: ['popup overran the surface edge; nested input box/double ring', 'fixed'], multiselect: ['same two defects', 'fixed'],
  colorpicker: ['native swatch with inner rectangle → full swatch (native picker kept for the OS colour dialog)', 'fixed'], datepicker: ['native date input kept on the main branch; custom calendar is DONE on branch phase-2.7.3-calendar but costs host +1.2 KiB (over budget) — owner decision', 'pending (decision)'],
  rating: ['label localised; stars use --nmd-warn (brown in light, 4.5:1 text token)', 'partial'], counter: ['labels localised', 'fixed'], number: ['border fix only', 'fixed'], checkboxgroup: ['border fix', 'fixed'],
  segmented: ['stretched to the container width → fits content', 'fixed'], heatmap: ['fixed white value text became invisible on light cells in dark mode', 'fixed'],
  list: ['text-only → also accepts @listitem children (icon, title, description, trailing content); list semantics kept', 'fixed'], listitem: ['new', 'new'],
  'chart.bar': ['axis titles, log scale, locale numbers, localised empty state', 'fixed'], 'chart.line': ['same', 'fixed'], 'chart.area': ['same', 'fixed'],
  pagination: ['aria-label localised', 'fixed'], carousel: ['slide label localised', 'fixed'], breadcrumb: ['aria-label localised', 'fixed'], scrollarea: ['aria-label localised', 'fixed'], dropdown: ['"More actions" label localised', 'fixed'], split: ['same', 'fixed'],
  'chart.pie': ['slices were placed with inconsistent offsets (a wedge missing, wrong sizes) and a stray hole → solid disc, shares exact', 'fixed'], timeline: ['first marker was clipped by the left edge', 'fixed'],
  skeleton: ['light placeholder is faint (decorative, matches shadcn)', 'accepted'], empty: ['dashed border faint (decorative)', 'accepted'], alert: ['text is muted for hierarchy; 4.5:1 token', 'accepted'],
};
const seenOf = new Map<string, boolean>(); const names: Record<string, string[]> = {};
for (const m of man) (names[m.category] ??= []).push(m.name);
for (const [cat, list] of Object.entries(names)) list.forEach((n, i) => seenOf.set(n, (SEEN[cat] ?? []).includes(Math.floor(i / 4) + 1)));
const rows: string[] = []; let seen = 0, cap = 0, nonv = 0;
for (const s of reg.all()) {
  const inMan = man.some((m) => m.name === s.name);
  let capture = 'sim', insp = 'não';
  if (NONVISUAL[s.category]) { capture = '—'; insp = `n/a: ${NONVISUAL[s.category]}`; nonv++; }
  else if (!inMan) { capture = 'não'; insp = 'não'; }
  else { cap++; if (seenOf.get(s.name)) { insp = 'sim (claro+escuro)'; seen++; } }
  const f = FIND[s.name]; rows.push(`| ${s.category} | @${s.name} | ${capture} | ${insp} | ${f ? f[0] : insp.startsWith('sim') ? 'sem defeito observado' : '—'} | ${f ? f[1] : insp.startsWith('sim') ? 'ok' : 'não revisado'} |`);
}
const total = reg.all().length;
const out = `# Matriz de auditoria de componentes — Fase 2.7.3

Gerada por \`benchmarks/visual/matrix273.ts\` a partir do registro real (${total} componentes) e das capturas em \`docs/phase-2.7.3/audit2/\` (runtime isolado, 520×360, claro e escuro, componente do exemplo oficial).

| medida | valor |
|---|---|
| componentes no registro | ${total} |
| não visuais (justificados) | ${nonv} |
| capturados em claro+escuro | ${cap} |
| **inspecionados individualmente** | **${seen}** |
| capturados mas não inspecionados | ${cap - seen} |
| sem captura visual (declarados) | ${total - nonv - cap} |

**Leitura honesta.** "Inspecionado" significa que a imagem do componente foi examinada nesta fase (folha de contato, claro e escuro). Os demais têm captura arquivada, mas **nenhuma revisão** — a fase 2.7.3 não cobriu 100% dos componentes. Componentes geométricos/de desenho (Drawing, Layout, Motion) seguem contratos funcionais (posição, tamanho, transformação), não aparência de formulário; foram deliberadamente não forçados ao estilo de botão/campo.

| categoria | componente | captura | inspeção | achado | estado |
|---|---|---|---|---|---|
${rows.join('\n')}
`;
writeFileSync('docs/phase-2.7.3/component-audit-matrix.md', out); console.log({ total, nonv, cap, seen, notInspected: cap - seen, noCapture: total - nonv - cap });
