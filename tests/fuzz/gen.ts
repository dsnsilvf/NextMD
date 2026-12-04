import fc from 'fast-check';

/** Reproducible fuzzing: FUZZ_SEED / FUZZ_RUNS override the defaults (CI uses the defaults; the nightly job raises FUZZ_RUNS). */
export const SEED = Number(process.env.FUZZ_SEED ?? 20261203);
export const RUNS = Number(process.env.FUZZ_RUNS ?? 150);
export const params = (runs = RUNS): fc.Parameters<unknown> => ({ seed: SEED, numRuns: runs, verbose: 0 });

/** Expression source text (via our own printer would hide printer bugs, so this is generated textually). */
const ident = fc.constantFrom('a', 'n', 'l', 'o', 's', 'x', 'undefinedVar', '__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty', 'length', 'emit', 'window', 'globalThis', 'this', 'Math', 'JSON');
const fnName = fc.constantFrom('len', 'sum', 'avg', 'min', 'max', 'round', 'sort', 'reverse', 'range', 'join', 'upper', 'lower', 'where', 'filter', 'map', 'pluck', 'groupBy', 'count', 'first', 'last', 'slice', 'format.currency', 'format.number', 'format.date', 'math.round', 'str.split', 'str.replace', 'list.sum', 'list.sortBy', 'eval', 'Function', 'fetch', 'alert', 'setTimeout', 'a.b.c', 'o.constructor', 'l.map', 'toString');
const str = fc.oneof(fc.string({ maxLength: 12 }), fc.constantFrom('', 'a', '__proto__', '</script>', '"', "'", '\\', '\n', 'javascript:alert(1)', '${1}', '{{', '}}', '😀', '\u0000'));
const q = (s: string) => JSON.stringify(s);
const BIN = ['+', '-', '*', '/', '%', '**', '==', '!=', '<', '>', '<=', '>=', '&&', '||', '??'] as const;

export const exprSrc: fc.Arbitrary<string> = fc.letrec((tie) => ({
  expr: fc.oneof({ maxDepth: 5, depthIdentifier: 'e' },
    fc.constant('1'), fc.constant('0'), fc.constant('1e308'), fc.constant('0.5'), fc.nat(1000).map(String), str.map(q), ident, fc.constantFrom('null', 'true', 'false'),
    fc.tuple(tie('expr'), ident).map(([o, p]) => `${o}.${p}`),
    fc.tuple(tie('expr'), ident).map(([o, p]) => `${o}?.${p}`),
    fc.tuple(tie('expr'), tie('expr')).map(([o, i]) => `${o}[${i}]`),
    fc.tuple(fnName, fc.array(tie('expr'), { maxLength: 3 })).map(([f, a]) => `${f}(${a.join(', ')})`),
    fc.tuple(tie('expr'), fc.constantFrom(...BIN), tie('expr')).map(([l, o, r]) => `(${l} ${o} ${r})`),
    fc.tuple(fc.constantFrom('!', '-', '+'), tie('expr')).map(([o, a]) => `${o}(${a})`),
    fc.tuple(tie('expr'), tie('expr'), tie('expr')).map(([t, a, b]) => `(${t} ? ${a} : ${b})`),
    fc.array(tie('expr'), { maxLength: 4 }).map((a) => `[${a.join(', ')}]`),
    fc.array(fc.tuple(fc.oneof(ident, str.map(q)), tie('expr')), { maxLength: 3 }).map((e) => `{ ${e.map(([k, v]) => `${k}: ${v}`).join(', ')} }`),
  ),
})).expr as fc.Arbitrary<string>;

/** Sources that look like documents: directives with random arguments, markdown lines, deep indentation, junk. */
const word = fc.constantFrom('card', 'grid', 'row', 'text', 'button', 'input', 'select', 'chart', 'table', 'modal', 'tabs', 'tab', 'accordion', 'form', 'badge', 'progress', 'canvas', 'rect', 'for', 'if', 'else', 'state', 'component', 'module', 'use', 'slot', 'emit', 'theme', 'bar', 'line', 'avatar', 'image', 'list', 'unknown');
const arg = fc.oneof(exprSrc, fc.tuple(fc.constantFrom('title', 'text', 'value', 'cols', 'gap', 'bind', 'click', 'color', 'visible', 'disabled', 'id', 'data', 'options', 'height', 'width', 'x', 'y', 'src'), exprSrc).map(([k, v]) => `${k}=${v}`));
const directive = fc.tuple(word, fc.array(arg, { maxLength: 4 }), fc.boolean(), fc.boolean()).map(([w, a, p, blk]) => (p || a.length ? `@${w}(${a.join(', ')})` : `@${w}`) + (blk ? ' {' : ''));
const closer = fc.constantFrom('}', '} @else {', '}', '@row { @badge("b") }', '@card { @glyph("x") @spacer() }', '} }');
const mdLine = fc.oneof(fc.string({ maxLength: 40 }), fc.constantFrom('# Título', '**bold** {{ a }}', '- item', '```', '~~~', '| a | b |', '{{', '}}', '// comment', '![i](asset://x)', '[l](javascript:1)'));
const state = fc.tuple(fc.constantFrom('a', 'n', 'l', 'o', 's'), exprSrc).map(([n, e]) => `@state ${n} = ${e}`);
const line = fc.tuple(fc.nat(8), fc.oneof({ weight: 5, arbitrary: directive }, { weight: 3, arbitrary: mdLine }, { weight: 3, arbitrary: closer }, { weight: 1, arbitrary: state })).map(([d, l]) => ' '.repeat(d) + l);
export const docSrc: fc.Arbitrary<string> = fc.array(line, { maxLength: 40 }).map((ls) => ['@state a = 1', '@state n = 3', '@state l = [3, 1, 2]', '@state o = { k: 1 }', '@state s = "txt"', ...ls].join('\n'));
export const rawText: fc.Arbitrary<string> = fc.oneof(fc.string({ maxLength: 400, unit: 'binary' }), fc.string({ maxLength: 400, unit: 'grapheme' }), fc.array(fc.constantFrom('@', '(', ')', '[', ']', '{', '}', '{{', '}}', '"', "'", '\n', '  ', '\t', '\\', '=', ',', '.', '?', ':', '//', '```', 'for', 'if', 'else', 'state', 'a', '1'), { maxLength: 120 }).map((x) => x.join('')));
