/**
 * Phase 2.7.4: generates the layered AI authoring references from the REAL registry, so the signatures cannot drift from the implementation.
 *   docs/ai/v2/core.txt        self-sufficient core (hand-written rules in docs/ai/src/core-head.txt + generated signatures of the core components)
 *   docs/ai/v2/modules/*.txt   one module per feature area (hand-written notes in docs/ai/src/modules/*.md + generated signatures of the listed components)
 *   docs/ai/v2/complete.txt    core + every module + signatures of every component
 * Usage: npx tsx scripts/gen-ai-reference.ts
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createDefaultRegistry } from '@nextmd/components';
import { UNIVERSAL_PROPS } from '@nextmd/core';
import { CHART_INAPPLICABLE, describeChartApplicability } from '@nextmd/runtime';

const root = new URL('..', import.meta.url).pathname;
const reg: any = createDefaultRegistry();
const all: any[] = reg.all();
/** `Category/name` disambiguates components that exist in two categories (@text: flow text in Interface, canvas text in Drawing). */
const by = (n: string) => { const [c, nm] = n.includes('/') ? n.split('/') : [undefined, n]; return all.find((s) => s.name === nm && (!c || s.category === c)); };

/** One component → `@name(positional?, named=a|b (=default), …)  — doc`. Signatures are the registry, nothing else. */
const firstSentence = (d: string) => { const x = d.replace(/\s+/g, ' ').trim(); const m = /^(.{20,110}?[.;:])(\s|$)/.exec(x); return (m ? m[1]! : x.slice(0, 110)).replace(/\.$/, ''); };
export function signature(s: any, withDoc = true): string {
  const ignored: readonly string[] = CHART_INAPPLICABLE[s.name] ?? [];   // shared chart options this kind does not draw: never advertised as functional
  const parts = s.props.filter((p: any) => !p.universal && !ignored.includes(p.name)).map((p: any) => {
    const t = p.type === 'enum' ? p.values.join('|') : p.type === 'string' ? '' : p.type;
    const def = p.default !== undefined && p.default !== '' && !(s.name === 'form' && /Text$/.test(p.name)) ?   // @form labels default to Portuguese: never teach that in an English reference (the rule is written in core/forms)
       `(=${JSON.stringify(p.default)})` : '';
    const named = p.positional === false;
    return `${p.name}${named || p.type === 'enum' || t ? '=' : ''}${t}${def}${p.required ? '*' : named ? '' : '?'}`;
  });
  const body = s.body && s.body !== 'nodes' && s.body !== 'none' ? ` ⏎${s.body === 'pairs' ? 'label: value…' : s.body === 'rows' ? 'a | b…' : s.body === 'lines' ? 'lines…' : s.body}` : '';
  return `@${s.name}(${parts.join(', ')})${body}${withDoc ? ' — ' + firstSentence(s.doc) : ''}`;
}

const CORE = ['row', 'column', 'grid', 'box', 'stack', 'spacer', 'divider', 'card', 'heading', 'Interface/text', 'caption', 'badge', 'button', 'link', 'glyph', 'avatar', 'input', 'select', 'checkbox', 'switch', 'slider', 'textarea', 'form', 'table', 'metric', 'list', 'alert.info', 'progress', 'chart.bar', 'chart.line', 'image', 'scrollarea'];
const MODULES: Record<string, { about: string; components: string[]; needs: string[] }> = {
  layout: { about: 'Page structure, shells, responsive layout, scrolling regions.', components: ['container', 'overlay', 'shell', 'sidebar', 'main', 'header', 'footer', 'navigation', 'navitem', 'toolbar', 'breadcrumb', 'splitpane', 'scrollarea', 'layer', 'anchor', 'grid', 'row', 'column', 'box', 'stack'], needs: [] },
  components: { about: 'Content and interface components beyond the core: tabs, accordion, modal, drawer, popover, tooltip, stepper, pagination, carousel, empty states, media.', components: ['tabs', 'tab', 'label', 'accordion', 'accordions', 'modal', 'chip', 'drawer', 'trigger', 'popover', 'tooltip', 'stepper', 'step', 'pagination', 'carousel', 'skeleton', 'spinner', 'empty', 'alert.success', 'alert.warning', 'alert.error', 'video', 'audio', 'gallery', 'image.group', 'timeline', 'tree', 'listitem'], needs: ['core'] },
  forms: { about: 'Every input control, validation and submit.', components: ['input', 'textarea', 'select', 'checkbox', 'radio', 'switch', 'slider', 'rangeslider', 'combobox', 'multiselect', 'checkboxgroup', 'rating', 'counter', 'number', 'colorpicker', 'datepicker', 'buttongroup', 'segmented', 'toggle', 'iconbutton', 'dropdown', 'split', 'item', 'form'], needs: ['core', 'reactivity'] },
  reactivity: { about: 'State, computed values, events, actions, patches and host events.', components: ['emit', 'timer', 'events'], needs: ['core', 'expressions'] },
  expressions: { about: 'Operators, built-in functions, string/list/format helpers, limits.', components: [], needs: ['core'] },
  charts: { about: 'Charts and data visualisation.', components: ['chart.bar', 'chart.line', 'chart.area', 'chart.donut', 'chart.pie', 'chart.scatter', 'chart.radar', 'chart.gauge', 'chart.heatmap', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'metric'], needs: ['core'] },
  canvas: { about: 'Vector drawing, diagrams, flows and animation.', components: ['canvas', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'star', 'ngon', 'triangle', 'diamond', 'arc', 'sector', 'ring', 'arrow', 'path', 'Drawing/text', 'icon', 'node', 'connect', 'group', 'flow', 'animation', 'keyframe', 'parallel', 'animate'], needs: ['core'] },
  themes: { about: 'Design tokens, @style, @variant, states, dark mode, custom aesthetics.', components: ['theme', 'style', 'variant', 'useTheme', 'scope', 'hover', 'focus', 'active', 'selected', 'checked', 'disabled'], needs: ['core'] },
  composition: { about: 'Reusable components, slots, fills, modules, patches.', components: ['page', 'outlet'], needs: ['core', 'reactivity'] },
  accessibility: { about: 'Names, roles, keyboard, contrast, motion — what the renderer provides and what authors must supply.', components: [], needs: ['core'] },
  host: { about: 'Permissions, capabilities, locked documents, host events, i18n — decisions that belong to the host.', components: ['permissions', 'events'], needs: ['core'] },
};
const universal = `Universal props (all visual components except Drawing shapes): ${UNIVERSAL_PROPS.map((u: any) => u.name).join(' ')}`;
const sigs = (names: string[]) => names.map((n) => by(n)).filter(Boolean).map((s) => '- ' + signature(s)).join('\n');
const missing = [...CORE, ...Object.values(MODULES).flatMap((m) => m.components)].filter((n) => !by(n));
if (missing.length) { console.error('Unknown components in generator lists (fix the lists, never document what does not exist):', [...new Set(missing)].join(', ')); process.exit(1); }

const out = join(root, process.env.AI_V2_OUT ?? 'docs/ai/v2'); mkdirSync(join(out, 'modules'), { recursive: true });
const head = readFileSync(join(root, 'docs/ai/src/core-head.txt'), 'utf8').trimEnd().replace('<<chart-kinds>>', describeChartApplicability());
const modIndex = Object.entries(MODULES).map(([k, m]) => `- ${k}: ${m.about}${m.needs.length ? ` (needs: ${m.needs.join(', ')})` : ''}`).join('\n');
const core = `${head}\n\n## Core component signatures (generated from the registry)\nFormat: \`name\` positional (\`?\` optional, \`*\` required) · \`name=type|a|b\` named/enum · \`(=default)\`. ${universal.split(': ')[0]}: ${UNIVERSAL_PROPS.slice(0, 40).map((u: any) => u.name).join(' ')} …(more: styling module).\n${sigs(CORE)}\n\n## Modules (ask for one when the task needs it)\n${modIndex}\n`;
writeFileSync(join(out, 'core.txt'), core);
let complete = core;
for (const [k, m] of Object.entries(MODULES)) {
  const f = join(root, 'docs/ai/src/modules', `${k}.md`); const notes = existsSync(f) ? readFileSync(f, 'utf8').trimEnd() : '';
  const txt = `# Module: ${k}\n${m.about}${m.needs.length ? `\nRead first: ${m.needs.join(', ')}.` : ''}\n\n${notes}\n\n## Signatures (generated)\n${sigs(m.components) || '(no components: language-level module)'}\n`;
  writeFileSync(join(out, 'modules', `${k}.txt`), txt); complete += '\n' + txt;
}
complete += `\n# Every component (generated)\n${universal}\n${all.map((s) => '- ' + signature(s, false)).join('\n')}\n`;
writeFileSync(join(out, 'complete.txt'), complete);
console.log('written', out, existsSync(join(root, 'docs/ai/src/modules')) ? readdirSync(join(root, 'docs/ai/src/modules')).length + ' module notes' : '0 module notes');
