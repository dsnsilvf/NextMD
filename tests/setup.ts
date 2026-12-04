// Existing suites exercise untrusted-profile semantics in-realm (happy-dom). Production hosts must NOT do this: NextMDView refuses
// `untrusted-in-realm` runtimes by default. tests/isolation-default.test.tsx turns this back off and asserts the refusal.
if (typeof document !== 'undefined') { const m = await import('@nextmd/renderer-react'); m.setUnsafeUnisolatedDefault(true); }
export {};
