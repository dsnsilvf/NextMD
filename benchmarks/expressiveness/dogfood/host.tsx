// The ONLY non-NextMD code of the dogfooding prototype: initialise the real runtime, register the five .nmdtheme files of /themes, mount the document.
import { createRoot } from 'react-dom/client';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { parseThemeFile } from '@nextmd/runtime';
import { createDefaultRegistry } from '@nextmd/components';
import site from './site.generated.mdx2';
import saas from '../../../themes/saas.nmdtheme';
import mono from '../../../themes/mono.nmdtheme';
import devtools from '../../../themes/devtools.nmdtheme';
import editorial from '../../../themes/editorial.nmdtheme';
import enterprise from '../../../themes/enterprise.nmdtheme';
const reg = createDefaultRegistry();
const library = Object.assign({}, ...[saas, mono, devtools, editorial, enterprise].map((t) => (parseThemeFile(t, reg) as any).themes));
const host = createHost({ security: { profile: 'trusted' } } as never);
const inst = host.create({ source: site, styling: { allowExternalThemes: true, library } as never, surface: host.createSurface({ type: 'application' }) } as never);
createRoot(document.getElementById('root')!).render(<NextMDView runtime={inst.runtime} allowUnisolated />);
