import { exampleOf } from '@nextmd/components/examples';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createDefaultRegistry, logicDocs } from '@nextmd/components';
import { GLOBAL_FUNCTIONS, NAMESPACES, METHODS, CHART_INAPPLICABLE } from '@nextmd/runtime';
import { SPEC_VERSION } from '@nextmd/core';

/** DOCS_OUT (relative to the repo root) redirects the output; the drift test uses it to compare against the committed files. */
const OUT = process.env.DOCS_OUT ? new URL(`../${process.env.DOCS_OUT.replace(/\/?$/, '/')}`, import.meta.url) : new URL('../docs/', import.meta.url); mkdirSync(OUT, { recursive: true });
const r = createDefaultRegistry();
let md = `# Component reference\n\n> Generated from the component registry (\`npm run docs\`). NextMD spec v${SPEC_VERSION}.\n\nPositional arguments follow the order of the property table; properties marked *named* can only be passed by name.\n\n## Language constructs\n\n| Construct | Syntax | Description |\n|---|---|---|\n`;
for (const l of logicDocs) md += `| \`@${l.name}\` | \`${l.syntax}\` | ${l.doc} |\n`;
md += `| \`@slot\` | \`@slot\` | Inside \`@component\`: renders the children given by the caller. |\n`;
import { UNIVERSAL_PROPS } from '@nextmd/core';
md += `\n## Universal properties\n\nAccepted by every component except the Drawing shapes, \`@theme\`, \`@emit\`, \`@tab\` and \`@step\` (and only where the component does not declare a property of the same name). All take reactive expressions.\n\n| Property | Type | Description |\n|---|---|---|\n`;
for (const u of UNIVERSAL_PROPS) md += `| \`${u.name}\` | ${u.type === 'enum' ? u.values!.join(' \\| ') : u.type} | ${u.doc} |\n`;
for (const cat of r.categories()) {
  md += `\n## ${cat}\n`;
  for (const s of r.all().filter((x) => x.category === cat)) {
    md += `\n### \`@${s.name}\`\n\n${s.doc}\n\n`;
    if (s.body && s.body !== 'nodes') md += `Body: **${s.body}**\n\n`;
    const ignored: readonly string[] = CHART_INAPPLICABLE[s.name] ?? [];   // accepted by the shared chart schema but not drawn by this kind
    if (s.props.some((x) => !x.universal)) {
      md += `| Property | Type | Default | Description |\n|---|---|---|---|\n`;
      for (const p of s.props.filter((x) => !x.universal && !ignored.includes(x.name))) {
        const t = p.type === 'enum' ? p.values!.join(' \\| ') : p.type;
        md += `| \`${p.name}\`${p.positional === false ? ' *(named)*' : ''}${p.required ? ' **\\***' : ''} | ${t} | ${p.default === undefined ? '' : `\`${JSON.stringify(p.default)}\``} | ${p.doc} |\n`;
      }
      md += '\n';
    }
    const present = ignored.filter((o) => s.props.some((x) => x.name === o));
    if (present.length) md += `Accepted but **not drawn** by this chart (ignored, reported as the \`inapplicable-prop\` info diagnostic): ${present.map((o) => `\`${o}\``).join(', ')}.\n\n`;
    if (exampleOf(s)) md += '```\n' + exampleOf(s) + '\n```\n';
  }
}
writeFileSync(new URL('components.md', OUT), md);
let fn = `# Built-in functions\n\nExpressions can only call the functions below — nothing else is callable.\n\n## Global\n\n\`${Object.keys(GLOBAL_FUNCTIONS).join('`, `')}\`\n`;
for (const [ns, o] of Object.entries(NAMESPACES)) fn += `\n## \`${ns}.*\`\n\n\`${Object.keys(o).map((k) => `${ns}.${k}`).join('`, `')}\`\n`;
fn += `\n## Familiar method calls (allowlist)\n\nThe calls below are accepted and lowered onto the registered operations (same limits, same budget). No other method exists; an unknown method, a wrong receiver or a wrong argument count is a static diagnostic with a suggestion.\n\n| call | runs | notes |\n|---|---|---|\n`;
for (const m of METHODS) fn += `| \`${m.receiver === 'string' ? 'text' : 'list'}.${m.name}(${m.args.map((_, i) => `a${i + 1}`).slice(0, Math.max(m.min, m.args.length)).join(', ')})\` | \`${m.op}\` | ${m.note ?? ''}${m.defaults ? ` default: ${JSON.stringify(m.defaults)}` : ''} |\n`;
fn += `\n\`{{ expr }}\` interpolates only in Markdown lines. Inside a string argument it is not interpolated (the validator warns \`interpolation-in-string\`): write \`"Items: " + n\`.\n`;
writeFileSync(new URL('functions.md', OUT), fn);
console.log('docs/components.md, docs/functions.md written');
