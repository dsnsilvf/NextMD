"""Phase 2.7.4.1 — consistency analysis of the registry (dist-authoring/schema/registry.json). Pure static analysis."""
import json,collections,sys
r=json.load(open('dist-authoring/schema/registry.json'))
comps=r['components']; U={p['name'] for p in r['universalProps']}
print(len(comps), dict(collections.Counter(c['category'] for c in comps)))
print('body',dict(collections.Counter(c.get('body') for c in comps)))
names=collections.Counter(c['name'] for c in comps); print('duplicate names',[n for n,x in names.items() if x>1])
pc=collections.Counter()
for c in comps:
    for p in c['props']: pc[p['name']]+=1
print('universal props',len(U),'| distinct own prop names',len(pc),'| decls',sum(pc.values()),'| single-use names',sum(1 for x in pc.values() if x==1))
print(pc.most_common(30))
print('positional arity',sorted(collections.Counter(sum(1 for p in c['props'] if p.get('positional')) for c in comps).items()))
grp={'color/fill':['bg','fill','color','fg','accent','stroke','border','outline','tint'],'size':['w','h','width','height','size','fs','r','radius','rx','ry'],'align':['align','items','place','justify','anchor','valign','position','side','placement','direction'],'gap':['gap','gapx','gapy','spacing'],'strokeW':['strokeWidth','bw','thickness'],'rotate':['rotate','rotation','angle'],'text':['text','label','title','content','value','name','caption'],'handler':['click','change','submit','select','input'],'state':['bind','value','checked','selected','open','active','current','page']}
for g,ns in grp.items():
    print('##',g)
    for n in ns:
        cs=[c['name'] for c in comps if any(p['name']==n for p in c['props'])]
        print(f"  {n}{' [UNIVERSAL]' if n in U else ''}: {len(cs)} comps", ','.join(cs[:16]), '...' if len(cs)>16 else '')
# own props that shadow universal names
sh=collections.defaultdict(list)
for c in comps:
    for p in c['props']:
        if p['name'] in U: sh[p['name']].append(c['name'])
print('own props that shadow a universal prop:',{k:v for k,v in sh.items()})
# enum value vocab
ev=collections.defaultdict(set)
for c in comps:
    for p in c['props']:
        if p.get('values'): ev[p['name']].add(tuple(p['values']))
print('props with >1 distinct enum vocab:'); 
for k,v in ev.items():
    if len(v)>1: print('  ',k,len(v),[list(x) for x in list(v)[:4]])
