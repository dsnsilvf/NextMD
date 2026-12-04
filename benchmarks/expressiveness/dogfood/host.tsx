// The ONLY non-NextMD code of the dogfooding prototype: initialise the real runtime, register the two .nmdtheme files, mount the document.
import { createRoot } from 'react-dom/client';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { parseThemeFile } from '@nextmd/runtime';
import { createDefaultRegistry } from '@nextmd/components';
import site from './site.generated.mdx2';
import aurora from './aurora.nmdtheme';
import paper from './paper.nmdtheme';
const reg = createDefaultRegistry();
const library = { ...(parseThemeFile(aurora, reg) as any).themes, ...(parseThemeFile(paper, reg) as any).themes };
const host = createHost({ security: { profile: 'trusted' } } as never);
const inst = host.create({ source: site, styling: { allowExternalThemes: true, library } as never, surface: host.createSurface({ type: 'application' }) } as never);
createRoot(document.getElementById('root')!).render(<NextMDView runtime={inst.runtime} allowUnisolated />);
