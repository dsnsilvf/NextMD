import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IncrementalParser, parse, parseExpression, printDocument, printExpr } from '@nextmd/parser';
import { docSrc, exprSrc, params, rawText } from './gen';

const strip = (v: unknown): unknown => Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !/span/i.test(k)).map(([k, x]) => [k, strip(x)])) : v;
const errors = (r: ReturnType<typeof parse>) => r.diagnostics.filter((d) => d.severity === 'error').length;

describe('parser fuzz (seeded, see tests/fuzz/gen.ts)', () => {
  it('parse() is total: never throws, always returns a document, in bounded time', () => {
    fc.assert(fc.property(fc.oneof(rawText, docSrc), (src) => {
      const t = performance.now();
      const r = parse(src);
      expect(r.document.type).toBe('Document');
      expect(Array.isArray(r.diagnostics)).toBe(true);
      expect(performance.now() - t).toBeLessThan(1500);
    }), params());
  });
  it('streaming parse of any text never throws', () => {
    fc.assert(fc.property(rawText, (src) => { const r = parse(src, { streaming: true }); expect(r.document.type).toBe('Document'); }), params());
  });
  it('incremental parser: final result equals a full parse, for any chunking', () => {
    fc.assert(fc.property(docSrc, fc.array(fc.integer({ min: 1, max: 40 }), { minLength: 1, maxLength: 60 }), (src, sizes) => {
      const full = parse(src);
      const inc = new IncrementalParser();
      let i = 0, k = 0;
      while (i < src.length) { const n = sizes[k++ % sizes.length]!; inc.write(src.slice(i, i + n)); i += n; }
      const fin = inc.finish();
      expect(strip(fin.document)).toEqual(strip(full.document));
      expect(fin.diagnostics.filter((d) => d.severity === 'error').length).toBe(errors(full));
    }), params(80));
  });
  it('incremental parser: EVERY intermediate snapshot equals a full streaming parse of the same prefix (nested blocks are memoized)', () => {
    // deep, regular documents so that closed nested blocks are reused across snapshots
    const nested = fc.array(fc.tuple(fc.nat(3), fc.constantFrom('@card(title="t")', '@row', '@badge("b")', '@if a > 0', '@else', '@for i in l', 'texto **x** {{ a }}', '', '// c', '```', '@state z = 1', '@row { @badge("b") @spacer() }')), { minLength: 3, maxLength: 40 })
      .map((xs) => {   // well-formed braces: openers (card/row/if/else/for) get a body that is closed before a shallower line
        const out: string[] = []; const open: number[] = []; let prev = -1;
        for (const [d, l] of xs) {
          const dd = Math.min(d, prev + 1);
          while (open.length && open.at(-1)! >= dd) { out.push('  '.repeat(open.pop()!) + '}'); }
          const opens = /^@(card|row|if|else|for)(?![\w])/.test(l) && !l.includes('{');
          out.push('  '.repeat(dd) + l + (opens ? ' {' : ''));
          if (l.trim()) prev = dd;
          if (opens) open.push(dd);
        }
        while (open.length) out.push('  '.repeat(open.pop()!) + '}');
        return out.join('\n') + '\n';
      });
    fc.assert(fc.property(nested, fc.array(fc.integer({ min: 1, max: 30 }), { minLength: 1, maxLength: 40 }), (src, sizes) => {
      const inc = new IncrementalParser();
      let i = 0, k = 0;
      while (i < src.length) {
        const n = sizes[k++ % sizes.length]!;
        const r = inc.write(src.slice(i, i + n)); i += n;
        expect(strip(r.document), `prefix ${JSON.stringify(src.slice(0, i))}`).toEqual(strip(parse(src.slice(0, i), { streaming: true }).document));
      }
    }), params(120));
  });
  it('incremental parser handles interrupted streams (cut anywhere) without throwing', () => {
    fc.assert(fc.property(docSrc, fc.nat(5000), (src, cut) => {
      const inc = new IncrementalParser();
      const r = inc.write(src.slice(0, cut % (src.length + 1)));
      expect(r.document.type).toBe('Document');
    }), params());
  });
  it('printer: print(parse(x)) is a fixed point and re-parses to the same structure (any generated expression)', () => {
    fc.assert(fc.property(exprSrc, (e) => {
      let a;
      try { a = parseExpression(e); } catch { return; }          // unparseable generated text is fine; we test the parseable ones
      const text = printExpr(a);
      const b = parseExpression(text);
      expect(strip(b)).toEqual(strip(a));
      expect(printExpr(b)).toBe(text);
    }), params(400));
  });
  it('printer: documents round-trip structurally when they parse without errors', () => {
    fc.assert(fc.property(docSrc, (src) => {
      const r = parse(src);
      // irregular indentation is *normalized* by the printer (it is already reported as a warning), so it cannot round-trip
      if (errors(r) || r.diagnostics.some((d) => d.code === 'inconsistent-indent' || d.code === 'unexpected-indent')) return;
      const text = printDocument(r.document);
      const again = parse(text);
      expect(errors(again), text).toBe(0);
      expect(strip(again.document)).toEqual(strip(r.document));
    }), params());
  });
  it('official examples are stable under print/parse', () => {
    const dir = join(process.cwd(), 'examples');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.mdx2'))) {
      const a = parse(readFileSync(join(dir, f), 'utf8')).document;
      expect(strip(parse(printDocument(a)).document), f).toEqual(strip(a));
    }
  });
});
