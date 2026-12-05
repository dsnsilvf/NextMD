import { exampleOf } from '@nextmd/components/examples';
import { writeFileSync } from 'node:fs';
import { createDefaultRegistry, logicDocs } from '@nextmd/components';
import { GLOBAL_FUNCTIONS, NAMESPACES } from '@nextmd/runtime';
import { SPEC_VERSION } from '@nextmd/core';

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
    if (s.props.some((x) => !x.universal)) {
      md += `| Property | Type | Default | Description |\n|---|---|---|---|\n`;
      for (const p of s.props.filter((x) => !x.universal)) {
        const t = p.type === 'enum' ? p.values!.join(' \\| ') : p.type;
        md += `| \`${p.name}\`${p.positional === false ? ' *(named)*' : ''}${p.required ? ' **\\***' : ''} | ${t} | ${p.default === undefined ? '' : `\`${JSON.stringify(p.default)}\``} | ${p.doc} |\n`;
      }
      md += '\n';
    }
    if (exampleOf(s)) md += '```\n' + exampleOf(s) + '\n```\n';
  }
}
writeFileSync(new URL('../docs/components.md', import.meta.url), md);
let fn = `# Built-in functions\n\nExpressions can only call the functions below — nothing else is callable.\n\n## Global\n\n\`${Object.keys(GLOBAL_FUNCTIONS).join('`, `')}\`\n`;
for (const [ns, o] of Object.entries(NAMESPACES)) fn += `\n## \`${ns}.*\`\n\n\`${Object.keys(o).map((k) => `${ns}.${k}`).join('`, `')}\`\n`;
writeFileSync(new URL('../docs/functions.md', import.meta.url), fn);
console.log('docs/components.md, docs/functions.md written');
