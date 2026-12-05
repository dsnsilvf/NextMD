"""Does each reference document state the correct form for each observed error class? Heuristic regex presence checks (NOT a comprehension test)."""
import re,json
D={'llms.txt (2.7.3)':'docs/ai/llms.txt','core.txt':'docs/ai/v2/core.txt','canvas module':'docs/ai/v2/modules/canvas.txt','complete.txt':'docs/ai/v2/complete.txt'}
T={k:open(v).read() for k,v in D.items()}
chk=[
 ('T01 shapes use fill/stroke (not bg/border)',r'(fill/stroke|`fill`)'),
 ('T01b drawing signature lists fill= / stroke= for @circle',r'@circle\([^)]*fill'),
 ('T02 canvas takes width/height (not w/h)',r'@canvas\((width|w)\b'),
 ('T03 polygon points shown as list of pairs',r'@polygon\(\[\['),
 ('T04 text inside single-line {} is an error',r'(Text next to `\{`|same line is an error|✗)'),
 ('T04b INVALID example shown as valid: @badge { @glyph(...) Ok }',r'@badge \{ @glyph\("check"\) Ok \}'),
 ('T05 declarations one per line',r'(ONE PER LINE|one per line|one declaration per line)'),
 ('T06 justify vocabulary lists between',r'justify=between|start \| center \| end \| between|between \| around'),
 ('T06b states space-between is wrong',r'space-between'),
 ('T07 flex values documented (row|column|true)',r'flex[^.]{0,40}(row\|column|row, column)'),
 ('T08 @shell children restricted to sidebar/header/main/footer',r'@shell[^.]{0,200}(@sidebar|@main)'),
 ('T09 bind to component param needs `: binding`',r'v: binding|: binding'),
 ('T10 @use is for modules, call local components directly',r'(never `@use`|@use` imports modules|not `@use`)'),
 ('T11 font must be a single family name',r'(plain family|single family|font: ?"?(sans|serif|mono))'),
 ('T12 @text styling: weight/fg, not bold/color',r'@text[^.\n]{0,120}(fg=|weight=)'),
 ('T13 static-render caveat (state-dependent text)',r'(closed modal|only after|hidden until)'),
 ('T14 strokeWidth is a separate prop from stroke',r'strokeWidth'),
 ('T17 rotation vs rotate',r'rotation'),
]
out={}
print('check'.ljust(66),' | '.join(k[:14].ljust(14) for k in D))
for name,rx in chk:
    row=[bool(re.search(rx,T[k])) for k in D]; out[name]=dict(zip(D,row))
    print(name.ljust(66),' | '.join(('YES' if v else '-').ljust(14) for v in row))
json.dump(out,open('docs/phase-2.7.4.1/data/doc-coverage.json','w'),indent=1)
