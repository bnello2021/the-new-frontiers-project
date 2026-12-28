"""A second family of uneven curves and one-date controls. See rank-plan.md."""
import argparse
import csv
import json
from pathlib import Path
import numpy as np
from detector import blur
from scenes import SEED, make
from rank import HOLD, evaluate
from study import HERE, writerows
from signals import X,Y,normalize


def changed(sky,seed,track):
    rng=np.random.default_rng(seed)
    base,noise=normalize(sky[:,::-1,:])
    scale=np.sqrt(noise[0]*noise[1])
    a,b=np.array(rng.uniform(18,110,2))
    while True:
        u,v=np.array(rng.uniform(18,110,2))
        if 17<=np.hypot(u-a,v-b)<=64:
            break
    def draw(x,y,strong):
        theta=rng.uniform(-np.pi,np.pi)
        along=(X-x)*np.cos(theta)-(Y-y)*np.sin(theta)
        transverse=(X-x)*np.sin(theta)+(Y-y)*np.cos(theta)
        rad=rng.uniform(13,27)
        length=rng.uniform(5,8.2)
        loc=rng.uniform(-6,6)
        width=rng.uniform(1.1,1.85)
        amplitude=rng.uniform(8,14) if strong else rng.uniform(3,8)
        # A tapered parabolic ridge with variable local brightness, rather
        # than the circular, unimodal profile used to train the classifier.
        modulation=1+rng.choice([-.72,.9])*np.exp(-.5*((along-loc)/1.6)**2)
        profile=np.exp(-.5*((transverse-along**2/(2*rad))/width)**2-.5*(along/length)**2)
        source=scale*amplitude*profile*modulation
        return np.stack([blur(source.astype('f4'),s)/n for n,s in zip(noise,[.72,.95])])
    faint=draw(a,b,False)
    bright=draw(u,v,True)
    if track:
        angle=rng.uniform(0,np.pi)
        d=(X-63.5)*np.cos(angle)+(Y-63.5)*np.sin(angle)-rng.uniform(-29,29)
        line=np.exp(-.5*(d/rng.uniform(.95,1.85))**2)*rng.uniform(5.5,16)
        base[0]+=line
    truth={'B':(a,b),'A':(u,v)}
    # Keep B in the answer key in every control. A match measures overlap
    # with its intended location even when B is absent on one or both dates.
    yield 'both', base+faint+bright,truth
    yield 'solo', base+faint,{'B':(a,b)}
    for label,include in [('first',[1,0]),('second',[0,1]),('neither',[0,0])]:
        yield label,base+faint*np.array(include,dtype='f4')[:,None,None]+bright,truth


def run(folder,results,out):
    model=json.loads((out/'rank-model.json').read_text(encoding='utf8'))
    data=[]
    for t in HOLD:
        with (results/(t+'-followup.csv')).open(encoding='utf8') as f:
            ids=[r['id'] for r in csv.DictReader(f) if r['version']=='both']
        assert len(set(ids))==len(ids)==240
        entries,_,get=make(folder,t)
        coords=[tuple(map(int,s.split('-')[1:]))for s in ids]
        assert set(coords)<=set(entries)
        for i,(key,sky) in enumerate(get(coords)):
            assert key==ids[i]
            seed=SEED+2501+HOLD.index(t)*250+i
            for version,image,truth in changed(sky,seed,i%2):
                x,y=truth['B']
                data.append(dict(id=key,section=t,seed=seed,line=i%2,condition=version,
                                 xB=round(float(x),6),yB=round(float(y),6),
                                 **evaluate(image,truth,model)))
        print(t,len(data),'evaluations so far',flush=True)
    writerows(out/'rank-transfer.csv',data)
    for condition in ('both','solo','first','second','neither'):
        print(condition,[(k,sum(r[k+'_B'] for r in data if r['condition']==condition))
                          for k in ('base','raw','full')])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--results',type=Path,default=HERE/'results')
    a=p.parse_args()
    run(a.archive,a.results,a.out)
