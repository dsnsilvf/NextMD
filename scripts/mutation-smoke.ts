/** Mutation smoke test: disables one security guard at a time and requires the related tests to FAIL (proof the tests are not vacuous).
 *  `npx tsx scripts/mutation-smoke.ts` — needs a clean working tree for the mutated files; restores each file with `git checkout`. */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const root = new URL('..', import.meta.url).pathname;
interface M { id: string; file: string; from: string; to: string; cmd: string[]; env?: Record<string, string> }
const V = ['npx', 'vitest', 'run'];
const mutants: M[] = [
  { id: 'broker: grant check removed (deny-by-default)', file: 'packages/isolated/src/broker.ts', from: "if (!this.allowed(ctx.instanceId, name, scope)) return fail(", to: "if (false as boolean) return fail(", cmd: [...V, 'tests/isolated/protocol-broker.test.ts'] },
  { id: 'protocol: sequence replay check removed', file: 'packages/isolated/src/protocol.ts', from: "(m.seq as number) <= expect.lastSeq", to: "(m.seq as number) < -1e9", cmd: [...V, 'tests/isolated/protocol-broker.test.ts'] },
  { id: 'resources: private-address block removed', file: 'packages/core/src/resource-broker.ts', from: "!p.allowPrivateAddresses && PRIVATE.test", to: "false && PRIVATE.test", cmd: [...V, 'tests/isolated/protocol-broker.test.ts', 'tests/resource-unified.test.tsx', 'tests/fuzz/security-surfaces.fuzz.test.tsx'] },
  { id: 'resources: credentials-in-URL check removed', file: 'packages/core/src/resource-broker.ts', from: "if (u.username || u.password) return { ok: false", to: "if (false as boolean) return { ok: false", cmd: [...V, 'tests/isolated/protocol-broker.test.ts', 'tests/resource-unified.test.tsx', 'tests/fuzz/security-surfaces.fuzz.test.tsx'] },
  { id: 'NextMDView: untrusted-in-realm refusal removed', file: 'packages/renderer-react/src/NextMDView.tsx', from: "if (t === 'untrusted-in-realm' &&", to: "if (false as boolean && t === 'untrusted-in-realm' &&", cmd: [...V, 'tests/isolation-default.test.tsx'] },
  { id: 'iframe sandbox: allow-same-origin added', file: 'packages/isolated/src/parent.ts', from: "SANDBOX_FLAGS = 'allow-scripts'", to: "SANDBOX_FLAGS = 'allow-scripts allow-same-origin'", cmd: [...V, 'tests/browser/isolated.test.ts', '-t', 'I1'], env: { NMD_BROWSER: 'chromium' } },
  { id: "CSP: connect-src 'none' replaced by *", file: 'packages/isolated/src/parent.ts', from: "`connect-src 'none'`", to: "`connect-src *`", cmd: [...V, 'tests/browser/isolated.test.ts', '-t', 'I2: guest has no network'], env: { NMD_BROWSER: 'chromium' } },
];
const rows: string[] = []; let survived = 0;
for (const m of mutants) {
  const path = root + m.file; const orig = readFileSync(path, 'utf8');
  if (!orig.includes(m.from)) { rows.push(`| ${m.id} | MUTATION NOT APPLICABLE (source changed) |`); survived++; continue; }
  writeFileSync(path, orig.replace(m.from, m.to));
  const r = spawnSync(m.cmd[0]!, m.cmd.slice(1), { cwd: root, env: { ...process.env, ...m.env }, encoding: 'utf8', timeout: 240000 });
  writeFileSync(path, orig);
  const killed = r.status !== 0; if (!killed) survived++;
  rows.push(`| ${m.id} | ${killed ? 'KILLED (tests failed)' : 'SURVIVED (tests still pass: vacuous!)'} |`);
  console.log(rows.at(-1));
}
const md = `# Mutation smoke (security guards)\n\n| mutant | result |\n|---|---|\n${rows.join('\n')}\n\nSurvived: ${survived}/${mutants.length}\n`;
writeFileSync(root + 'docs/phase-2.6/mutation-smoke.md', md); console.log(md); process.exit(survived ? 1 : 0);
