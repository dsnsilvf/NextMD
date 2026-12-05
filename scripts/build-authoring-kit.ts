/** Phase 2.7.4: builds the standalone authoring kit (no monorepo needed): node >= 20 only. Output: dist-authoring/ (ignored by git) and nextmd-authoring-kit.zip. */
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createDefaultRegistry } from '@nextmd/components';
import { UNIVERSAL_PROPS, SPEC_VERSION } from '@nextmd/core';

const root = new URL('..', import.meta.url).pathname, out = join(root, 'dist-authoring');
rmSync(out, { recursive: true, force: true }); for (const d of ['bin', 'docs/modules', 'schema', 'examples', 'challenges']) mkdirSync(join(out, d), { recursive: true });
const common = { bundle: true, platform: 'node' as const, format: 'esm' as const, target: 'node20', absWorkingDir: root, logLevel: 'error' as const, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }, minify: false };
await build({ ...common, entryPoints: ['packages/cli/src/bin.ts'], outfile: join(out, 'bin/nextmd.mjs'), banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
writeFileSync(join(out, 'bin/tokens.src.ts'), "import { encode as o200k } from 'gpt-tokenizer/encoding/o200k_base'; import { encode as cl100k } from 'gpt-tokenizer/encoding/cl100k_base'; import { readFileSync } from 'node:fs'; for (const f of process.argv.slice(2)) { const s = readFileSync(f, 'utf8'); console.log(JSON.stringify({ file: f, chars: s.length, o200k: o200k(s).length, cl100k: cl100k(s).length, note: 'OpenAI tokenizers (exact for GPT families); NOT the tokenizer of current Claude models' })); }\n");
await build({ ...common, entryPoints: [join(out, 'bin/tokens.src.ts')], outfile: join(out, 'bin/tokens.mjs'), banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
rmSync(join(out, 'bin/tokens.src.ts'));
for (const f of ['nextmd.mjs', 'tokens.mjs']) { const p = join(out, 'bin', f); writeFileSync(p, '#!/usr/bin/env node\n' + readFileSync(p, 'utf8').split('\n').filter((l) => !l.startsWith('#!')).join('\n')); }
cpSync(join(root, 'docs/ai/v2/core.txt'), join(out, 'docs/core.txt')); cpSync(join(root, 'docs/ai/v2/complete.txt'), join(out, 'docs/complete.txt'));
for (const f of readdirSync(join(root, 'docs/ai/v2/modules'))) cpSync(join(root, 'docs/ai/v2/modules', f), join(out, 'docs/modules', f));
cpSync(join(root, 'docs/components.md'), join(out, 'docs/components-full-human.md'));
const reg: any = createDefaultRegistry();
writeFileSync(join(out, 'schema/registry.json'), JSON.stringify({ specVersion: SPEC_VERSION, universalProps: UNIVERSAL_PROPS, components: reg.all().map((s: any) => ({ category: s.category, name: s.name, doc: s.doc, body: s.body ?? 'nodes', allowChildren: s.allowChildren, props: s.props.filter((p: any) => !p.universal).map((p: any) => ({ name: p.name, type: p.type, values: p.values, default: p.default, required: p.required, positional: p.positional !== false, doc: p.doc })) })) }, null, 1));
// validated examples: every ```mdx2 block of core + modules (verified by tests/ai-reference.test.ts)
let n = 0; for (const f of ['core.txt', ...readdirSync(join(root, 'docs/ai/v2/modules')).map((x) => `modules/${x}`)]) for (const m of readFileSync(join(root, 'docs/ai/v2', f), 'utf8').matchAll(/```mdx2\n([\s\S]*?)```/g)) writeFileSync(join(out, 'examples', `${String(++n).padStart(2, '0')}-${f.replace(/\W+/g, '-').replace(/-txt$/, '')}.mdx2`), m[1]!);
// challenges: briefs only. NO reference solutions are included.
const sc = join(root, 'benchmarks/expressiveness/scenarios');
for (const d of readdirSync(sc).filter((x) => /^B\d\d$/.test(x))) { const m = JSON.parse(readFileSync(join(sc, d, 'manifest.json'), 'utf8')); writeFileSync(join(out, 'challenges', `${d}.json`), JSON.stringify({ id: m.id, title: m.title, requirements: m.requirements, design: m.design, requiredText: m.requiredText, note: 'Write ONE .mdx2 document. Validate with: node bin/nextmd.mjs check yours.mdx2 --strict --agent' }, null, 1)); }
writeFileSync(join(out, 'README.md'), `# NextMD authoring kit (spec ${SPEC_VERSION}) — standalone, Node ≥ 20, no install

1. Learn: \`docs/core.txt\` (self-sufficient core), then only the modules a task needs (\`docs/modules/*.txt\`); \`docs/complete.txt\` has everything; \`docs/components-full-human.md\` is the human reference.
2. Write a \`.mdx2\` document. Validate: \`node bin/nextmd.mjs check my.mdx2 --strict --agent\` (one compact line per diagnostic: \`line:col severity code message → fix hint\`; exit 1 on errors). Format: \`node bin/nextmd.mjs fmt my.mdx2 --check\`.
3. Count tokens: \`node bin/tokens.mjs file1 file2\` (OpenAI tokenizers; not Claude's).
4. Machine-readable schema of every component/property/enum/default: \`schema/registry.json\`.
5. Challenges: \`challenges/B01..B10.json\` (briefs + required text; **no solutions**). Examples (all validated): \`examples/\`.
Not included (needs the full repo): the visual renderer and screenshot capture. Reference harness for model runs: see the repository, \`benchmarks/ai-harness/\`.
`);
console.log('kit built', n, 'examples');
