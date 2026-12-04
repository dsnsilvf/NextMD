// Generates docs/ai/catalog.generated.txt from the REAL registry (host.catalog), so the component signatures given to AIs cannot drift from the implementation.
import { createNextMD } from '@nextmd/host'; import { writeFileSync } from 'node:fs';
const host: any = createNextMD({} as never);
const c: string = host.catalog('full'); writeFileSync('docs/ai/catalog.generated.txt', c); console.log(c.length, 'chars');
