"""Phase 2.7.6.1 — same heuristic presence checks as docs/phase-2.7.4.1/data/doc-coverage.py, applied to the CURRENT shipped references and to the live host.catalog(). Heuristic (regex), NOT a comprehension test."""
import re,json,sys
D={'host.catalog(full)':'docs/phase-2.7.6.1/data/catalog-full.txt','llms.txt':'docs/ai/llms.txt','v2/core.txt':'docs/ai/v2/core.txt','v2/canvas.txt':'docs/ai/v2/modules/canvas.txt','v2/layout.txt':'docs/ai/v2/modules/layout.txt','v2/complete.txt':'docs/ai/v2/complete.txt'}
T={k:open(v).read() for k,v in D.items()}
chk=[
 ('T01 shapes use fill/stroke, NOT bg/border (explicit)',r'(not\s+`?bg|Do NOT use the box properties|use `?fill`?[^.]{0,40}not|not `bg`/`border`)'),
 ('T01b @circle signature lists fill=',r'@circle\([^)]*fill'),
 ('T01c catalog still says "Any component also takes ... bg= border= w= h="',r'Any component also takes[^.]*bg='),
 ('T02 states the canvas size rule (width/height; w/h)',r'@canvas\((width|w)\b'),
 ('T03 polygon points shown as list of pairs',r'@polygon\(\[\['),
 ('T04 text next to { is an error',r'(Text next to `\{`|same line is an error|✗)'),
 ('T05 declarations one per line',r'(ONE PER LINE|one per line|one declaration per line)'),
 ('T06 states `between` (not space-between)',r'(justify=between|between \| around|never `space-between`)'),
 ('T07 flex values documented (row|column|true)',r'flex[^.\n]{0,40}(row\|column|row, column|row \| column)'),
 ('T08 @shell children restricted',r'@shell[^.\n]{0,200}(@sidebar|@main)'),
 ('T09 `: binding` for writable params',r': binding'),
 ('T10 @use is for modules / call local components directly',r'(never `@use`|@use` imports modules|not `@use`)'),
 ('T11 font = a single family name',r'(plain family|single family|font: ?"?(sans|serif|mono))'),
 ('T12 flow @text: weight/fg, not bold/color',r'@text[^.\n]{0,160}(fg=|weight=)'),
 ('T13 static-render caveat',r'(closed modal|only after|hidden until)'),
 ('R1 responsive rule is max-width / desktop-first',r'(desktop-first|max-width|WIDEST)'),
 ('R2 allowed methods list',r'(includes|startsWith)[^\n]{0,80}(toLowerCase|trim)'),
 ('R3 {{ }} only in Markdown lines (not string args)',r'(not interpolated|ONLY in Markdown|only in Markdown|interpolates in Markdown)'),
]
out={}
print('check'.ljust(66),' | '.join(k[:12].ljust(12) for k in D))
for name,rx in chk:
    row=[bool(re.search(rx,T[k])) for k in D]; out[name]=dict(zip(D,row))
    print(name.ljust(66),' | '.join(('YES' if v else '-').ljust(12) for v in row))
json.dump(out,open('docs/phase-2.7.6.1/data/doc-coverage-now.json','w'),indent=1)
