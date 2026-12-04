import { createElement } from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { createNextMD, type HostEvent, type InstanceOptions } from '@nextmd/host';
import { NextMDView, type NextMDViewProps } from '@nextmd/renderer-react';

export { cleanup, act };
/** Mounts a NextMD document in happy-dom through the real host API + React renderer. */
export function mountDoc(source: string, opts: Partial<InstanceOptions> = {}, view: Partial<NextMDViewProps> = {}) {
  const events: HostEvent[] = [];
  const nm = createNextMD({ legacyUnrestricted: true });
  const inst = nm.create({ source, onEvent: (e) => events.push(e), trustSyntheticEvents: true, ...opts });
  const r = render(createElement(NextMDView, { runtime: inst.runtime, ...view }));
  return { ...r, inst, nm, events, root: r.container.querySelector('.nmd-root') as HTMLElement };
}
