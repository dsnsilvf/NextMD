# NextMD structural grammar (Phase 2.7)

Normative for the structure of `.mdx2` documents. Expressions are specified in `docs/spec.md` (unchanged). Everything here is implemented in
`packages/parser/src/parser.ts` and exercised by `tests/syntax-blocks.test.ts` and `tests/fuzz/blocks.fuzz.test.ts`.

## 1. The only structure mechanism is the block

```
document   = { item } ;
item       = directive | markdown-line | comment | "}" ;     (* "}" closes the innermost open block *)
directive  = "@" name [ "(" args ")" | shorthand-args ] [ "{" { item } "}" ] ;
comment    = "//" { any } end-of-line ;
```

Indentation never changes the tree. These documents are identical:

```
@card {
  @row {
    @caption("Total revenue")
    @spacer()
  }
  # $12,450
}
```
```
@card {
@row {
@caption("Total revenue")
@spacer()
}
# $12,450
}
```
```
@card { @row { @caption("Total revenue") @spacer() }
# $12,450 }
```
(the third form is accepted by the grammar; Markdown inside it is on its own line, see §4).

## 2. When a block is required, optional or forbidden

| construct | block |
|---|---|
| `@if`, `@else if`, `@else`, `@for`, `@component` | **required** (`expected-block` error otherwise) |
| components whose schema has a node body (`@card`, `@row`, `@button` with composed content…) | optional |
| leaf components (`@badge`, `@glyph`, `@spacer`, …) | not needed; writing `@badge("x") { }` is accepted but pointless |
| components with `body: 'none'` | a block is a validation **warning** (`unexpected-body`) from the schema, not a syntax error |
| `@state`, `@computed`, `@nextmd` | never take a block (the `{` would be an unexpected token) |

Data bodies (`pairs`, `rows`, `lines`, `config`, `sheet`) are Markdown-like text inside the block; their internal line layout (e.g. the indentation of `@tree`) is **data**, not structure.

## 3. Lexical rules (no regular-expression grammar: a hand-written scanner)

1. A directive starts where `@` is followed by a letter or `_`, **at the start of a line** or **right after a completed component on the same line** (compact form).
2. `}` closes a block when it is the first non-blank character of a line, or follows a completed component on the same line. Elsewhere in Markdown text `{` and `}` are ordinary characters.
3. `//` starts a comment at the start of a line or after a completed component; it runs to the end of the line.
4. A header (everything between the name and the optional `{`) lives on one line unless a `(` `[` `{` opened inside it is still open, in which case it continues across lines.
5. Strings (`"…"`, `'…'`), expression object literals (`{ a: 1 }`) and `{{ expr }}` interpolations are scanned by the expression lexer; their braces are never structural.
6. Fenced code blocks (``` or ~~~, at least 3) are **opaque** to the structural scanner: no braces, `@` or `//` inside. A fence that is never closed swallows the rest of its block and is reported (`unterminated-fence`, then `unclosed-block`).
7. Escapes for Markdown lines that would otherwise be structural: `\@` (the line starts with `@name`) and `\}` (the line starts with `}`). A prose line that must start with `//` can start with a different character (e.g. a zero-width word joiner) or live inside a code fence.
8. A block opened by `{` that is never closed is an error naming the opener (`unclosed-block`, span = the opening header); a `}` with nothing to close is `unmatched-brace`.

## 4. Compact blocks

`@row { @glyph("check") @caption("Done") }` uses the same grammar. A compact block contains components only: text that is neither `@name…`, `}` nor a comment after a completed component is `unexpected-text`.
Markdown always goes on its own line.

## 5. Markdown margin

The first non-blank line of a Markdown run sets its base margin; up to that many columns are removed from every line of the run (so formatter indentation is invisible), and deeper indentation stays (nested lists, indented code, `@tree` bodies).
The formatter indents Markdown by block depth (two spaces per level) and the parser removes it again, which makes `format(parse(x))` a fixed point.

## 6. Limits (host-configurable, `ParseLimits`)

`maxSourceLength` (500 000), `maxDepth` (40), `maxNodes` (20 000), `maxLineLength` (4 000), `maxBlockChildren` (20 000). Exceeding depth or nodes stops parsing with a diagnostic (`limit-depth`, `limit-nodes`); exceeding the line length drops the line (`line-too-long`).

## 7. Error recovery

A header that fails to parse is reported and skipped; if its line ends by opening a block, that block is parsed and discarded so the braces of what follows stay balanced. Streaming input turns errors at the end of the available text into `incomplete` info.

## 8. Formatter

`nextmd fmt` / `formatSource`: two spaces per level, one component per line, blocks always expanded, `@else` on the closing brace, strings/Markdown/fences verbatim, comments kept (each on its own line before the item that follows it), at most one blank line between items. Documents with syntax errors are never rewritten. Idempotence and AST equivalence are fuzz-tested.

## 9. Literals and references (ADR-2.7-02)

Numbers, booleans, `null`, strings, arrays and objects are literals by syntax. A bare identifier is a reference to state/computed/loop variables, **except** that in an `enum` property a bare identifier equal to a declared value is that value (so `type=email` is the literal even if `@state email` exists). In `string`, `color` and `url` properties an identifier that is not a variable is its own name (`color=green`); quote a value (`"green"`) for an unconditional literal. Pending: a diagnostic when a `string`-typed bare word is shadowed by a variable with the same name.
