"""Phase 2.7.4.1 — root-cause taxonomy of the 28 first-try failures of the preserved 2.7.3 run (offline). Tags are assigned from diagnostics by explicit rules
(printed), with three documented manual overrides. A cell can carry several tags."""
import json,re,collections
R=json.load(open('docs/phase-2.7.4.1/data/raw-diagnostics.json'))
DRAW={'rect','circle','ellipse','line','polygon','star','ngon','triangle','diamond','arc','sector','ring','arrow','path','node','connect','canvas','text'}
def tags(cell):
    t=collections.OrderedDict(); f=cell['res'][0]
    for d in f['diags']:
        m=d['message']; s=d.get('src') or ''; c=d['code']
        mm=re.match(r'@(\w+) has no property "(\w+)"',m)
        if c=='unknown-prop' and mm:
            comp,p=mm.groups()
            if comp=='canvas' and p in('w','h'): t['T02 canvas w/h (universal sizing on @canvas)']=1
            elif comp in DRAW-{'text','canvas'} and p in('bg','border','bw','color','fg'): t['T01 shape styled with box vocabulary (bg/border/bw/color)']=1
            elif comp=='text' and p in('bold','color'): t['T12 interface @text given canvas-@text props (bold/color)']=1
            elif p=='rotation': t['T17 rotation vs rotate (own prop on some shapes only)']=1
            else: t[f'T99 other unknown-prop @{comp}.{p}']=1
        elif c=='bad-prop' and 'points' in m: t['T03 polygon points as SVG string']=1
        elif c=='bad-prop' and 'shape' in m: t['T15 invalid enum value (@node shape=rounded)']=1
        elif c=='invalid-color' and re.search(r'"\d+" is not a valid color',m): t['T14 stroke used as width (stroke=2)']=1
        elif c=='unexpected-text':
            if re.match(r'@(style|hover|focus|active|disabled|theme)\b',s) or re.search(r'\{\s*[\w.]+\s*:\s*"',s): t['T05 inline declaration block (@style(x) { bg: "#fff" })']=1
            else: t['T04 text inside a single-line { } block / after a component']=1
        elif c=='undefined-variable' and m.split('"')[1] in('space','between','around','none'): t['T06 CSS keyword read as expression (space-between, none)']=1
        elif c=='bad-style-value' and m.startswith('flex'): t['T07 flex used as grow/CSS shorthand']=1
        elif c=='bad-style-value' and 'font' in m or c=='bad-token' and 'font' in m: t['T11 CSS font stack as font value']=1
        elif c=='invalid-child': t['T08 child not allowed by parent (@row in @shell / nesting in @style)']=1
        elif c=='bind-not-state': t['T09 bind= on a component parameter']=1
        elif c in('unknown-component','bad-use') and '@use' in m or c in('unknown-function','undefined-variable') and 'StatCard' in m: t['T10 @use for a local component']=1
        elif c in('unclosed-block',): t['(cascade) unclosed-block']=1
        elif c in('invalid-value',) : t['T15 invalid enum value (@node shape=rounded)']=1
    if f['missing'] and not any(k.startswith('T') for k in t): pass
    if f['missing'] and all(m in f['doc'] for m in f['missing']) and not any(d['severity']=='error' for d in f['diags']): t['T13 required text not in static render (state-dependent or filtered)']=1
    # manual overrides, documented
    if cell['scenario']=='B06' and cell['sample']==1:
        t.pop('T13 required text not in static render (state-dependent or filtered)',None); t['T16 functional logic error (valid syntax, list.where(...,"All") empties the list)']=1
    return list(t)
rows=[]
for c in R:
    if c['firstTryClean']: continue
    rows.append({'cell':f"{c['scenario']}#{c['sample']}",'scenario':c['scenario'],'tags':tags(c),'repaired_to_clean':(len(c['res'][-1]['diags'])==0 and not c['res'][-1]['missing'])})
cnt=collections.Counter(t for r in rows for t in r['tags'] if not t.startswith('(cascade)'))
tot=len(rows); print('failing cells',tot)
cum=0
print('Pareto by cells (a cell counts once per tag):')
seen_cells=set()
for t,n in cnt.most_common():
    print(f'  {n:2d}  {t}')
# Pareto cover: greedy set cover of cells
rem=set(r['cell'] for r in rows); order=[]
by={t:set(r['cell'] for r in rows if t in r['tags']) for t in cnt}
while rem:
    t=max(by,key=lambda k:len(by[k]&rem)); g=len(by[t]&rem)
    if g==0: break
    order.append((t,g)); rem-=by[t]
print('Greedy cover (fixing tag removes cell only if it is the last tag? NO: cover = cells touched):'); cum=0
for t,g in order: cum+=g; print(f'  +{g:2d} cum {cum}/{tot}  {t}')
# cells that would be clean if a set of tags were removed
def resolved(rem_tags): return sum(1 for r in rows if all(t in rem_tags or t.startswith('(cascade)') for t in r['tags']))
print('cells whose ONLY problems are within a tag set:')
S={'T01':[k for k in cnt if k.startswith('T01')],'T02':[k for k in cnt if k.startswith('T02')]}
bytag={k.split()[0]:k for k in cnt}
for ids in (['T01','T02','T03'],['T01','T02','T03','T04','T05','T06'],['T13'],['T01','T02','T03','T04','T05','T06','T07','T08','T09','T10','T11','T12','T14','T15','T17']):
    ks={bytag[i] for i in ids if i in bytag}; print(' ',ids,resolved(ks),'/',tot)
print('by scenario:',collections.Counter(r['scenario'] for r in rows))
json.dump({'cells':rows,'counts':cnt.most_common()},open('docs/phase-2.7.4.1/data/taxonomy.json','w'),indent=1)

# ---- attribution (assessment; evidence level A = executable probe/code, B = reference-text grep, C = inference) ----
ATTR={ 'T01':('language+docs','A: registry (fill/stroke vs bg/border) + catalog.ts omits fill/stroke and claims "any component takes bg= border= w= h="'),
 'T02':('language+docs','A: probe canvas-w-h; same catalog sentence'),
 'T03':('language+docs','A: probe polygon-string-points (path accepts SVG string, polygon does not); B: llms.txt gives no type'),
 'T04':('docs+language','A: probe badge-glyph-text-block-doc — the 2.7.3 reference shows this exact form and the parser rejects it'),
 'T05':('language+docs','A: probe style-inline-decl; B: llms.txt has no one-per-line rule'),
 'T06':('docs+language','B: llms.txt never lists justify values; core does'),
 'T07':('docs','B: no reference states flex values'),
 'T08':('language(rule)','B: documented in llms.txt yet violated: rule is non-intuitive (@row directly in @shell)'),
 'T09':('model/rule','B: `v: binding` documented in llms.txt and core; violated'),
 'T10':('docs','B: llms.txt lacks "never @use"; core has it'),
 'T11':('docs+language','A: probe theme-font-stack; B: no reference states it'),
 'T12':('language','A: probes canvas-text-* vs flow-text-*: same name, opposite vocabularies'),
 'T13':('benchmark','A: B02 error message / B10 closed modal cannot appear in a static render'),
 'T14':('language','A: stroke is colour, strokeWidth is width (SVG: stroke-width)'),
 'T15':('language','C: enum vocabularies differ between @node shape and other shape words'),
 'T16':('model','A: source valid, behaviour wrong (list.where with "All")'),
 'T17':('language','A: probes star-rotation OK / ellipse-rotation WARN'),}
cells=collections.defaultdict(set)
for r in rows:
    for t in r['tags']:
        k=t.split()[0]
        if k in ATTR:
            for part in re.split(r'[+/]',ATTR[k][0].replace('(rule)','')): cells[part.strip()].add(r['cell'])
print('\nCells touched by attribution class (overlapping; 28 failing cells):',{k:len(v) for k,v in cells.items()})
excl=collections.Counter()
for r in rows:
    cls={p.strip() for t in r['tags'] if t.split()[0] in ATTR for p in re.split(r'[+/]',ATTR[t.split()[0]][0].replace('(rule)',''))}
    excl[tuple(sorted(cls))]+=1
print('Exact class sets per cell:'); [print('  ',k,v) for k,v in excl.most_common()]
json.dump({'attr':ATTR},open('docs/phase-2.7.4.1/data/attribution.json','w'),indent=1)
