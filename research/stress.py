"""Held-out backgrounds for a test of manufactured persistence.

Read followup-plan.md before interpreting. Reuses the range cache. No downloads.
"""
from pathlib import Path
from itertools import chain
import numpy as np
import csv, json, argparse
from signals import normalize,add_features,X,Y
from scenes import make,SLABS,read,SEED,coords
from detector import pick, maxima,ridge_pair,line_mask,nearby,MATCH,ALT_GAP
from study import writerows,HERE

VARIANTS=('both','second','first','neither')
def evaluate(obs,point):
    mask=line_mask(obs[0])
    raw=maxima(ridge_pair(obs),1,4)
    clean=[p for p in raw if not mask[p[1],p[0]]]
    methods={'base':pick(raw),'local':pick(clean),'combined':pick(clean,ALT_GAP)}
    if mask.any():
        fixed=obs.copy()
        fixed[0][mask]=fixed[1][mask]
        methods['borrow']=pick(maxima(ridge_pair(fixed),1,4))
    else:
        methods['borrow']=methods['base']
    # A conservative queue. Flag a patch if the central 5x5 pixels contain any copies.
    unverified=[p for p in methods['borrow'] if mask[p[1]-2:p[1]+3,p[0]-2:p[0]+3].any()]
    methods['held']=unverified
    methods['uncovered']=[p for p in methods['borrow'] if p not in unverified]
    return dict({k:int(nearby(point,v,MATCH)) for k,v in methods.items()},flag=int(mask.any()),area=int(mask.sum()))

def run_tile(folder,tile,sample_dir,output):
    prior={q['id'] for q,v in read(sample_dir,tile)}
    assert len(prior)==120
    allrows, _, get=make(folder,tile)
    eligible=[p for p in allrows if f"{tile}-{p[0]:04d}-{p[1]:04d}" not in prior]
    assert len(eligible)>=240
    rng=np.random.default_rng(SEED + 301 + SLABS.index(tile))
    seq=rng.choice(len(eligible),240,replace=False)
    out=[]
    for i,(key,views) in enumerate(get([eligible[s]for s in seq])):
        assert key not in prior
        seed=int(rng.integers(1,2147483647))
        base=normalize(views[:,::-1,:])[0]
        signal,targets,_,detail=add_features(views,{'seed':seed,'kind':1,'track':0})
        x,y=targets['B']
        near=i%2==0
        distance=rng.uniform(0,3) if near else rng.uniform(15,30)
        offset=distance*rng.choice([-1,1])
        while True:
            t=rng.uniform(0,2*np.pi)
            c,s=np.cos(t),np.sin(t)
            b=c*(x-63.5)+s*(y-63.5)+offset
            if abs(b)<44:
                break
        sd=rng.uniform(.95,1.85)
        height=rng.uniform(5.5,16)
        profile=np.exp(-.5*((c*(X-63.5)+s*(Y-63.5)-b)/sd)**2)*height
        for version in VARIANTS:
            img=np.stack([signal[0] if version in ('both','first')else base[0],
                          signal[1] if version in ('both','second') else base[1]])
            img[0]+=profile
            result=evaluate(img,(x,y))
            out.append(dict(id=key,tile=tile,seed=seed,version=version,near=int(near),
                         gap=round(distance,4),xB=round(x,3),yB=round(y,3),
                         angle=round(t,6),offset=round(b,6),width=round(sd,6),height=round(height,6),**result))
    writerows(output/(tile+'-followup.csv'),out)
    print(tile,len(out),'trials from',len(set(q['id']for q in out)),'windows',flush=True)
    return out

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--samples',type=Path,default=HERE/'samples')
    a=parser.parse_args()
    a.out.mkdir(exist_ok=True,parents=True)
    rows=list(chain.from_iterable(run_tile(a.archive,t,a.samples,a.out)for t in SLABS))
    for near in (1,0):
        for kind in VARIANTS:
            tests=[q for q in rows if q['near']==near and q['version']==kind]
            print(near,kind,len(tests),{m:sum(q[m]for q in tests)for m in ('base','local','combined','borrow','held','uncovered','flag')})

