/** Phase 2.7.4.2 — grading for the three configurations. A document is graded in ITS OWN syntax; nothing is silently repaired:
 *  naming-profile violations (wrong-profile names, legacy values, missing quotes) make a document NOT clean even though the adapter can still read it.
 *  `taskSatisfied` is evaluated on the canonicalised document (what the author evidently meant) and reported separately, never merged with cleanliness. */
import { check, toCanonicalSource, type Syntax } from '../../../experiments/authoring-profiles/index.ts';
import { envFor, type Scenario } from './scenarios.ts';

const SEM = new Set(['UNKNOWN_COMPONENT', 'UNKNOWN_PROPERTY', 'INVALID_ENUM', 'INVALID_LITERAL', 'DUPLICATE_PROPERTY', 'COMPONENT_NAME_COLLISION', 'NON_ROUNDTRIPPABLE']);
const NAMING = new Set(['PROFILE_NAME', 'MISSING_QUOTES', 'LEGACY_VALUE']);
export interface PGrade { syntax: Syntax; syntaxValid: boolean; semanticValid: boolean; profileConformant: boolean; warningFree: boolean; taskSatisfied: boolean; taskSatisfiedLenient: boolean; silentFailure: boolean; clean: boolean; legacyClean: boolean;
  categories: Record<string, number>; namingViolations: number; failure: string | null; diagnosticChars: number; canonical?: string; functional: boolean | null; visual: null }
export function gradeProfile(doc: string, syntax: Syntax, s: Pick<Scenario, 'check' | 'requiredText'>): PGrade {
  const r = check(doc, syntax); const cat: Record<string, number> = {};
  const bump = (k: string) => { cat[k] = (cat[k] ?? 0) + 1; };
  const syntaxErrors = r.syntax.filter((d) => d.severity === 'error'); syntaxErrors.forEach((d) => bump('syntax:' + d.code));
  r.profile.forEach((d) => bump(d.code)); r.production.forEach((d) => bump(`${d.severity}:${d.code}`));
  const syntaxValid = syntaxErrors.length === 0;
  const semanticValid = syntaxValid && !r.profile.some((d) => SEM.has(d.code)) && !r.production.some((d) => d.severity === 'error');
  const profileConformant = syntaxValid && !r.profile.some((d) => NAMING.has(d.code)); const warningFree = syntaxValid && !r.production.some((d) => d.severity === 'warning');
  let failure: string | null = null, canonical: string | undefined;
  if (syntaxValid) { try { const c = syntax === 'canonical' ? { text: doc } : toCanonicalSource(doc, syntax); canonical = c.text; const env = envFor(c.text); const t = env.text(); failure = s.requiredText.find((x) => !t.includes(x)) ? `missing text ${JSON.stringify(s.requiredText.find((x) => !t.includes(x)))}` : s.check(env); } catch (e) { failure = `exception: ${(e as Error).message}`; } } else failure = 'syntax error';
  const lenient = failure === null; const strict = lenient && semanticValid;
  const clean = syntaxValid && semanticValid && profileConformant && warningFree && strict;
  const diagnosticChars = [...r.profile.map((d) => d.message), ...r.production.map((d) => d.message), ...r.syntax.map((d) => d.message)].join('\n').length;
  return { syntax, syntaxValid, semanticValid, profileConformant, warningFree, taskSatisfied: strict, taskSatisfiedLenient: lenient, silentFailure: syntaxValid && semanticValid && profileConformant && warningFree && !lenient, clean, legacyClean: clean, categories: cat, namingViolations: r.profile.filter((d) => NAMING.has(d.code)).length, failure, diagnosticChars, canonical, functional: lenient ? true : syntaxValid ? false : null, visual: null };
}
