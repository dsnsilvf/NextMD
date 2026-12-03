import { createRoot } from 'react-dom/client';
import type { Runtime } from '@nextmd/runtime';
import { NextMDView, type NextMDViewProps } from './NextMDView';

/** Mounts a document instance (anything with a `.runtime`) into a DOM container. */
export function mount(target: { runtime: Runtime }, container: Element, options: Omit<NextMDViewProps, 'runtime'> = {}): { unmount(): void } {
  const root = createRoot(container);
  root.render(<NextMDView runtime={target.runtime} {...options} />);
  return { unmount: () => root.unmount() };
}
