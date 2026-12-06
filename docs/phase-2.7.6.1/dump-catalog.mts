/** Dumps the CURRENT `host.catalog('full')` text (what an integrator pastes into a system prompt). Read-only. */
import { writeFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';
const t: string = (createHost({ security: { profile: 'trusted' } } as never) as any).catalog('full');
writeFileSync('docs/phase-2.7.6.1/data/catalog-full.txt', t); console.log(t.length, 'chars');
process.exit(0);
