// Browser lab: mounts a document (from `#<urlencoded source>`) in a REAL browser and exposes handles for automated checks
// (focus, viewport edges, stress). Not part of the product; used by Phase 2.3 verification only.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { createNextMD } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import './styles.css';

const nm = createNextMD();
const w = window as unknown as Record<string, unknown>;
w.__nmd = {
  nm, createNextMD,
  mount(source: string, el: HTMLElement, opts: Record<string, unknown> = {}, view: Record<string, unknown> = {}, sync = false) {
    const inst = nm.create({ source, ...opts });
    const root = createRoot(el);
    const go = () => root.render(createElement(NextMDView, { runtime: inst.runtime, ...view }));
    if (sync) flushSync(go); else go();
    return { inst, unmount: () => { root.unmount(); inst.destroy(); } };
  },
};
const hash = decodeURIComponent(location.hash.slice(1));
if (hash) (w.__nmd as { mount: (s: string, e: HTMLElement) => void }).mount(hash, document.getElementById('root')!);
