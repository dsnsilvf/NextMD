import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IncrementalParser, parse } from '@nextmd/parser';

const dir = join(import.meta.dirname, '../examples');
const docs = readdirSync(dir).filter((f) => f.endsWith('.mdx2')).map((f) => [f, readFileSync(join(dir, f), 'utf8')] as const);
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

describe('incremental parser', () => {
  for (const [name, src] of docs) {
    it(`${name}: random chunking equals full parse`, () => {
      for (let round = 0; round < 15; round++) {
        const ip = new IncrementalParser();
        for (let i = 0; i < src.length;) { const n = 1 + Math.floor(rnd() * (round < 5 ? 3 : 40)); ip.write(src.slice(i, i + n)); i += n; }
        const r = ip.finish(), full = parse(src);
        expect(JSON.stringify(r.document) === JSON.stringify(full.document)).toBe(true);
        expect(r.diagnostics.map((d) => d.code + d.span.start.line)).toEqual(full.diagnostics.map((d) => d.code + d.span.start.line));
      }
    });
  }
  it('multi-line args and fences stream correctly', () => {
    const src = '# T\n@button("a", click=emit("x", {\n  a: 1,\n  b: 2\n}))\n```\n@card\n```\n@if 1 {\n  a\n\n} @else {\n  b\n}\n@metric("z", 1)\n';
    for (const n of [1, 2, 3, 7]) {
      const ip = new IncrementalParser();
      for (let i = 0; i < src.length; i += n) ip.write(src.slice(i, i + n));
      expect(JSON.stringify(ip.finish().document) === JSON.stringify(parse(src).document)).toBe(true);
    }
  });
  it('reuses node identity of closed items and never reports errors for the open tail', () => {
    const ip = new IncrementalParser();
    const a = ip.write('@metric("a", 1)\n@card {\n  @alert.info("x")\n}\n@metric("b", 2)\n@card {\n  @alert.info("par\n}');
    const first = a.document.children[0];
    expect(a.diagnostics.some((d) => d.severity === 'error')).toBe(false);
    const b = ip.write('tial")\n');
    expect(b.document.children[0]).toBe(first);
  });
  it('parses multi-line directive arguments', () => {
    const r = parse('@button("x", click=emit("a.b", {\n  q: 1,\n  w: [1, 2]\n}))\n@metric("m", )');
    expect(r.document.children[0]!.type).toBe('Element');
    expect(r.diagnostics.length).toBe(0);
  });
});
