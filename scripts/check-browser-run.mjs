// Fails unless the real-browser run executed the full expected set: every suite present, nothing failed, and at most the documented engine-specific skips.
import { readFileSync } from 'node:fs';
const MIN_TESTS = 85;          // 89 on Chromium, 88 elsewhere (+1 documented skip: I5 watchdog on engines that do not isolate the iframe thread); raise when tests are added
const MAX_SKIPPED = 1;
const SUITES = ['a11y-audit', 'a11y-protocol', 'exhaustion', 'geometry-stress', 'isolated', 'renderer-limits'];
const r = JSON.parse(readFileSync(process.argv[2] ?? 'browser-run.json', 'utf8'));
const problems = [];
if (r.numFailedTests > 0) problems.push(`${r.numFailedTests} failed`);
if (r.numPassedTests < MIN_TESTS) problems.push(`only ${r.numPassedTests} passed (< ${MIN_TESTS})`);
if (r.numPendingTests > MAX_SKIPPED) problems.push(`${r.numPendingTests} skipped (> ${MAX_SKIPPED})`);
for (const s of SUITES) if (!r.testResults.some((t) => t.name.includes(`/tests/browser/${s}.test`) && t.assertionResults.some((a) => a.status === 'passed'))) problems.push(`suite ${s} ran no passing test`);
if (problems.length) { console.error('browser run check FAILED: ' + problems.join('; ')); process.exit(1); }
console.log(`browser run check OK: ${r.numPassedTests} passed, ${r.numPendingTests} skipped`);
