import { defineConfig } from 'vitest/config';
// Real-browser suites (tests/browser) run only when an engine is selected (`NMD_BROWSER=chromium|firefox|webkit`, see `npm run test:browsers`):
// they are timing-sensitive and must not compete for CPU with the unit/fuzz workers. testTimeout is generous because fuzz/budget tests are CPU-bound.
export default defineConfig({ test: { include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx', 'packages/*/src/**/*.test.ts'], exclude: process.env.NMD_BROWSER ? ['node_modules/**'] : ['node_modules/**', 'tests/browser/**'], environment: 'node', setupFiles: ['tests/setup.ts'], testTimeout: 30000 } });
