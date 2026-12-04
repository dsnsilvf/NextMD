import { describe, expect, it } from 'vitest';
import { checkTree } from '../../packages/isolated/src/remote';
import { DEFAULT_RENDER_LIMITS, validateConfig } from '@nextmd/isolated';

const L = { ...DEFAULT_RENDER_LIMITS, maxNodes: 50, maxDepth: 10, maxDeclsPerNode: 20, maxStyleDecls: 100, maxCanvasItems: 30 };
const el = (name: string, children: unknown[] = [], extra: object = {}) => ({ type: 'element', name, children, props: {}, ...extra });
const chain = (n: number): unknown => (n === 0 ? 'leaf' : el('stack', [chain(n - 1)]));
describe('shell render guard (checkTree)', () => {
  it('accepts a normal tree (control) and counts nodes', () => { const r = checkTree([el('card', ['a', 'b'])], L); expect(r.ok).toBe(true); expect((r as { nodes: number }).nodes).toBe(3); });
  it('rejects too many nodes', () => expect(checkTree(Array.from({ length: 60 }, () => el('x')), L)).toMatchObject({ ok: false, kind: 'nodes' }));
  it('rejects excessive depth but accepts the same node count when shallow', () => { expect(checkTree([chain(30)], L)).toMatchObject({ ok: false, kind: 'depth' }); expect(checkTree([chain(5)], L).ok).toBe(true); });
  it('rejects too many declarations on one node and in total', () => {
    const fat = el('x', [], { sx: { box: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, 1])) } });
    expect(checkTree([fat], L)).toMatchObject({ ok: false, kind: 'declarations-per-node' });
    const mid = () => el('x', [], { sx: { self: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`k${i}`, 1])) } });
    expect(checkTree(Array.from({ length: 8 }, mid), L)).toMatchObject({ ok: false, kind: 'declarations' });
  });
  it('rejects too many canvas items but not the same number outside a canvas', () => {
    const shapes = Array.from({ length: 40 }, () => el('circle'));
    expect(checkTree([el('canvas', shapes)], { ...L, maxNodes: 1000 })).toMatchObject({ ok: false, kind: 'canvas-items' });
    expect(checkTree([el('stack', shapes)], { ...L, maxNodes: 1000 }).ok).toBe(true);
  });
  it('is cycle-safe (structured clone can carry cycles)', () => { const a: any = el('x'); a.children = [a]; expect(checkTree([a], L)).toMatchObject({ ok: false, kind: 'cycle' }); });
  it('config.render accepts known keys within range only', () => {
    const base = { profile: 'untrusted', surface: { type: 'panel', width: 10, height: 10 } };
    expect(validateConfig({ ...base, render: { maxNodes: 100, maxTreesPerSecond: 10 } }).ok).toBe(true);
    for (const bad of [{ evil: 1 }, { maxNodes: -1 }, { maxNodes: 'x' }, [], { maxDepth: 1e9 }]) expect(validateConfig({ ...base, render: bad }).ok).toBe(false);
  });
});
