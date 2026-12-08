/** Phase 2.7.6.9 (Task A.5) — offline re-evaluation of all stored benchmark runs.
 *  Read-only over `benchmarks/ai-harness/results/*.json`; writes `docs/phase-2.7.6.9/data/regrade.json`. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { verifyRequirements } from '../../benchmarks/ai-harness/requirements';
import { checkNextMD, scenarios, warningsOf } from '../../benchmarks/ai-harness/run';

interface StoredCell {
  tech?: string;
  scenario: string;
  sample: number;
  rounds: number;
  pass?: boolean;
  firstTryPass?: boolean;
  cleanPass?: boolean;
  firstPassSuccess?: boolean;
  success?: boolean;
  verdict?: string;
  firstPassVerdict?: string;
  firstErrors?: string[];
  errors?: string[];
  requirements?: {
    total: number;
    met: number;
    unmet: string[];
    firstTryMet?: number;
    firstTryUnmet?: string[];
  };
  outputs: string[];
}

interface StoredRun {
  provider: string;
  protocol?: string;
  cells: StoredCell[];
}

const RUNS: { file: string; label: string; group: 'matrix' | 'neon-medium' | 'sonnet-pilot' | 'neon-prev' }[] = [
  { file: 'run-1796740551332.json', label: 'Gemini 4 Neon (medium)', group: 'neon-medium' },
  { file: 'run-1796741391174.json', label: 'Gemini 4 Neon (low)', group: 'matrix' },
  { file: 'run-1796742217460.json', label: 'Gemini 4 Neon (high)', group: 'matrix' },
  { file: 'run-1796743372618.json', label: 'Gemini 4 Carbon (medium)', group: 'matrix' },
  { file: 'run-1796743568797.json', label: 'Gemini 4 Hydrogen (medium)', group: 'matrix' },
  { file: 'run-1796743659939.json', label: 'Sonnet 5.5 (agy, medium)', group: 'matrix' },
  { file: 'run-1796606618539.json', label: 'Sonnet 5.5 (pilot r1)', group: 'sonnet-pilot' },
  { file: 'run-1796668941171.json', label: 'Sonnet 5.5 (pilot r2)', group: 'sonnet-pilot' },
  { file: 'run-1796674613604.json', label: 'Gemini 4 Neon (prev B06/07/09)', group: 'neon-prev' },
];

const SC_MAP = new Map(scenarios().map((s) => [s.id, s]));

interface CellDiff {
  run: string;
  label: string;
  scenario: string;
  sample: number;
  firstCleanStored: boolean;
  firstCleanNow: boolean;
  firstPassBefore: boolean;
  firstPassAfter: boolean;
  unmetBefore: string[];
  unmetAfter: string[];
  reason: string;
}

interface RunSummary {
  file: string;
  label: string;
  group: string;
  provider: string;
  totalCells: number;
  noDiagFirstRoundStored: number;
  noDiagFirstRoundNow: number;
  firstPassBefore: number;
  firstPassAfter: number;
  pilotUnchanged: boolean;
  changedCells: CellDiff[];
}

const summaries: RunSummary[] = [];
const allChanges: CellDiff[] = [];

for (const meta of RUNS) {
  const path = `benchmarks/ai-harness/results/${meta.file}`;
  const run = JSON.parse(readFileSync(path, 'utf8')) as StoredRun;
  const cells = run.cells.filter((c) => !c.tech || c.tech === 'nextmd');

  let noDiagStored = 0;
  let noDiagNow = 0;
  let beforePass = 0;
  let afterPass = 0;
  let pilotUnchanged = true;
  const changedCells: CellDiff[] = [];

  for (const c of cells) {
    const out0 = c.outputs[0] ?? '';
    const sc = SC_MAP.get(c.scenario);
    const reqText = sc ? sc.requiredText : [];
    // Protocol 2 hides B10 Save/Cancel from static check (handled as functional hidden-content)
    const staticReqText = c.scenario === 'B10' ? reqText.filter((t) => t !== 'Save' && t !== 'Cancel') : reqText;

    const firstErrsStored = c.firstErrors ?? [];
    const storedClean = firstErrsStored.length === 0;
    const chk0 = checkNextMD(out0, staticReqText);
    const warns0 = warningsOf(out0);
    const nowClean = chk0.ok && warns0.length === 0;

    if (storedClean) noDiagStored++;
    if (nowClean) noDiagNow++;

    const unmetBefore = c.requirements?.firstTryUnmet ?? c.requirements?.unmet ?? [];
    const reqNow = verifyRequirements(c.scenario, out0);
    const unmetAfter = reqNow.unmet;

    const firstPassBefore = c.firstPassSuccess ?? (storedClean && unmetBefore.length === 0);
    // Strict First-Pass Success with stored diagnostics invariance + updated behavioral verifier:
    // Use stored diagnostic cleanliness so diagnostic/language changes from earlier phases do not distort verifier-only delta,
    // and also record `firstCleanNow` separately for transparency.
    const firstPassAfter = storedClean && unmetAfter.length === 0;

    if (firstPassBefore) beforePass++;
    if (firstPassAfter) afterPass++;

    const reqDiff = JSON.stringify(unmetBefore) !== JSON.stringify(unmetAfter);
    if (firstPassBefore !== firstPassAfter || reqDiff) {
      const removed = unmetBefore.filter((x) => !unmetAfter.includes(x));
      const added = unmetAfter.filter((x) => !unmetBefore.includes(x));
      const parts: string[] = [];
      if (removed.length) parts.push(`resolved unmet: ${removed.join(', ')}`);
      if (added.length) parts.push(`newly unmet: ${added.join(', ')}`);
      if (firstPassBefore !== firstPassAfter) parts.push(`strict FPS: ${firstPassBefore} -> ${firstPassAfter}`);
      const diff: CellDiff = {
        run: meta.file,
        label: meta.label,
        scenario: c.scenario,
        sample: c.sample,
        firstCleanStored: storedClean,
        firstCleanNow: nowClean,
        firstPassBefore,
        firstPassAfter,
        unmetBefore,
        unmetAfter,
        reason: parts.join('; '),
      };
      changedCells.push(diff);
      allChanges.push(diff);
      if (['B02', 'B05', 'B08', 'B10'].includes(c.scenario)) pilotUnchanged = false;
    }
  }

  summaries.push({
    file: meta.file,
    label: meta.label,
    group: meta.group,
    provider: run.provider,
    totalCells: cells.length,
    noDiagFirstRoundStored: noDiagStored,
    noDiagFirstRoundNow: noDiagNow,
    firstPassBefore: beforePass,
    firstPassAfter: afterPass,
    pilotUnchanged,
    changedCells,
  });
}

const outPath = 'docs/phase-2.7.6.9/data/regrade.json';
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify({ generatedBy: 'docs/phase-2.7.6.9/regrade.mts', summaries, allChanges }, null, 2) + '\n');

console.log('| Run | Model | Sem diag (1ª r.) | FPS estrito antes | FPS estrito depois | Mudanças |');
console.log('|---|---|---:|---:|---:|---|');
for (const s of summaries) {
  const ch = s.changedCells.map((x) => `${x.scenario}#${x.sample}(${x.unmetBefore.join('+')}->${x.unmetAfter.join('+') || 'ok'})`).join(', ') || '—';
  console.log(`| ${s.file} | ${s.label} | ${s.noDiagFirstRoundStored}/${s.totalCells} | ${s.firstPassBefore}/${s.totalCells} | ${s.firstPassAfter}/${s.totalCells} | ${ch} |`);
}
const pilotBad = summaries.filter((s) => !s.pilotUnchanged);
if (pilotBad.length) {
  console.error('ERROR: Pilot scenario counts changed!', pilotBad);
  process.exit(1);
}
console.log(`\nWrote ${outPath} (${allChanges.length} cell requirement changes; B02/B05/B08/B10 unchanged).`);
