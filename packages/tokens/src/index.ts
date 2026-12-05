/**
 * Token counting for measuring how compact a document is (tooling only: never imported by the runtime, host, guest or worker bundles).
 *
 * Honesty rules (Phase 2.7.1):
 *  - `o200k_base` and `cl100k_base` are OpenAI encodings (gpt-tokenizer). They are REAL token counts for those model families, not for Claude.
 *  - There is no public tokenizer for current Claude models. `@anthropic-ai/tokenizer` is the legacy Claude 2-era BPE: it is exposed only as `claudeLegacy`,
 *    labelled legacy, and must not be reported as the tokenizer of any current Claude model.
 *  - `approx` (≈ chars / 4) is an ESTIMATE, labelled as such, used only when no tokenizer is available.
 */
import { createRequire } from 'node:module';

export interface TokenCount { chars: number; bytes: number; o200k: number; cl100k: number; claudeLegacy: number }
export const TOKENIZERS = {
  o200k: 'gpt-tokenizer o200k_base — OpenAI GPT-4o/4.1 family encoding (exact for those models)',
  cl100k: 'gpt-tokenizer cl100k_base — OpenAI GPT-4 / 3.5 encoding (exact for those models)',
  claudeLegacy: '@anthropic-ai/tokenizer — LEGACY Claude 2-era BPE; NOT valid for current Claude models, shown only for continuity',
} as const;

const req = createRequire(import.meta.url);
let cache: { o: { encode(s: string): number[] }; c: { encode(s: string): number[] }; l: { countTokens(s: string): number } } | undefined;
const load = () => (cache ??= { o: req('gpt-tokenizer/encoding/o200k_base'), c: req('gpt-tokenizer/encoding/cl100k_base'), l: req('@anthropic-ai/tokenizer') });

/** Real counts with every available tokenizer. */
export function countTokens(text: string): TokenCount {
  const t = load();
  return { chars: text.length, bytes: Buffer.byteLength(text), o200k: t.o.encode(text).length, cl100k: t.c.encode(text).length, claudeLegacy: t.l.countTokens(text) };
}
/** Labelled estimate (≈ 4 characters per token). Never present it as a measurement. */
export const approxTokens = (text: string): { value: number; kind: 'estimate' } => ({ value: Math.ceil(text.length / 4), kind: 'estimate' });
