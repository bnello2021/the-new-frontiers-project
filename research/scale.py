"""Vary the Einstein radius while keeping the rest of a simulated scene fixed.
Reads only the two new strips from sectors.py. See scale-plan.md.
"""
import argparse
from pathlib import Path
import json
import numpy as np
from archive import HERE,SOURCES
from detector import assign
from rank import offers
from isothermal import model
from scenes import SEED,make
from sectors import NEW,TILE,catalog,overlap,sheet,write_json,variants
from study import writerows

LABELS=('both','first','second','neither','no_light')
ARMS=('raw','all')


def score(frame,truth,trained):
    views,_=variants(frame)
    out={}
    for m in ARMS:
        points=offers(views[m],trained)[0]['full']
        out[m+'_strict']=int(len(assign(points,truth,4))==2)
        out[m+'_pair']=int(len(assign(points,truth,8))==2)
        out[m+'_n']=len(points)
        out[m+'_xy']='|'.join(f'{x},{y}' for x,y,_ in points)
    return out,views['all']


def evaluate(archive,source,out,results,web):
    SOURCES.update(NEW)
    coordinates=catalog(source)
    subjects=json.loads((results/'sector-catalog.json').read_text(encoding='utf8'))
    radii={r['code']:r['einsteinArcsec']/subjects['pixelArcsec']
           for r in subjects['records'] if r['einsteinArcsec']}
    small=[k for k,r in radii.items() if r<14]
    assert len(small)==7 and len(radii)==8
    levels={'reference':None,**dict(sorted(radii.items(),key=lambda p:p[1]))}
    cells,_,crops=make(archive,TILE)
    eligible=[(x,y)for x,y in cells if not overlap(x,y,coordinates)][400:]
    assert len(eligible)==99
    ranked=json.loads((results/'rank-model.json').read_text(encoding='utf8'))
    rows=[]
    for i,(key,sky) in enumerate(crops(eligible)):
        seed=SEED+7901+i
        for code,r in levels.items():
            for condition,frame,truth,geometry in model(sky,seed,i%2,fixed_radius=r):
                scores,view=score(frame,truth,ranked)
                rows.append(dict(id=key,order=i,seed=seed,line=i%2,scale=code,condition=condition,
                                 **geometry,**scores))
                if web and i==0 and condition=='both':
                    web.mkdir(exist_ok=True,parents=True)
                    sheet(web/('scale-'+code+'.png'),[frame,view])
        if i%20==0:
            print(i+1,'background blocks complete',flush=True)
    assert len(rows)==99*9*5
    out.mkdir(exist_ok=True,parents=True)
    writerows(out/'scale-test.csv',rows)
    tab={}
    binary={}
    for level,radius in levels.items():
        t=dict(radius=radius)
        for cond in LABELS:
            sample=[s for s in rows if s['scale']==level and s['condition']==cond]
            assert [s['order'] for s in sample]==list(range(99))
            t[cond]={arm:{k:sum(s[arm+'_'+k] for s in sample)for k in ('strict','pair','n')} for arm in ARMS}
            if cond=='both':
                binary[level]=np.array([s['all_strict'] for s in sample])
        tab[level]=t
        print(level,radius,'strict raw / all',t['both']['raw']['strict'],t['both']['all']['strict'],
              'loose all',t['both']['all']['pair'],'without foreground',t['no_light']['all']['strict'],
              'negative strict',sum(t[v]['all']['strict']for v in LABELS[1:4]))
    diff=np.stack([binary[t]-binary['reference']for t in small])
    assert diff.shape==(7,99)
    rng=np.random.default_rng(SEED+7999)
    sample=rng.integers(0,99,size=(10000,99))
    effects=diff.mean(axis=0)[sample].mean(axis=1)
    estimate=dict(blocks=99,smaller=small,reference=int(binary['reference'].sum()),
                  smallHits=int(sum(binary[k].sum() for k in small)),comparisons=693,
                  delta=round(float(diff.mean()),6),gain=int((diff>0).sum()),loss=int((diff<0).sum()),
                  interval=[round(float(x),6)for x in np.quantile(effects,[.025,.975])])
    write_json(out/'scale.json',dict(levels=tab,paired=estimate))
    print(estimate)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('source',type=Path,help='Pinned COWLS catalog')
    p.add_argument('out',type=Path)
    p.add_argument('--results',type=Path,default=HERE/'results')
    p.add_argument('--example-dir',type=Path)
    a=p.parse_args()
    evaluate(a.archive,a.source,a.out,a.results,a.example_dir)
