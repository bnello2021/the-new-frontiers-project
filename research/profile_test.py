"""Exploratory, first-visit-only stripe profile subtraction. See profile-plan.md."""
import argparse
import csv
from pathlib import Path
from itertools import chain
import numpy as np
from detector import line_mask, pick, maxima, ridge_pair, nearby, remap, MATCH
from signals import normalize, add_features, X, Y
from scenes import make, SLABS, read, SEED
from study import writerows, HERE
from stress import VARIANTS

METHODS = ('base', 'local', 'borrow', 'profile')


def remove_line(one, mask):
    """Return image with the long median profile subtracted, or the input if unreliable."""
    y,x = np.where(mask)
    if len(x) < 160:
        return one
    h,k = np.mean(x),np.mean(y)
    values,axes = np.linalg.eigh(np.cov(x,y))
    if values[1] < 10*values[0]:
        return one
    u,v = axes[:,1]
    r = np.arange(-12,12.1,.5,dtype=np.float32)
    t = np.arange(-182,183,dtype=np.float32)
    xp = h+u*t[None,:]-v*r[:,None]
    yp = k+v*t[None,:]+u*r[:,None]
    valid = (xp>=0)&(xp<=127)&(yp>=0)&(yp<=127)
    if valid.sum(axis=1).min()<44:
        return one
    z = remap(one,xp,yp)
    profile = np.nanmedian(np.where(valid,z,np.nan),axis=1)
    sky = np.median(np.r_[profile[:6],profile[-6:]])
    estimate = np.maximum(0,profile-sky)
    if estimate.max()<2.5:
        return one
    # Reject unrelated positive excursions well away from the main track.
    estimate[np.abs(r-r[np.argmax(estimate)])>6]=0
    pos = -v*(X-h)+u*(Y-k)
    return one-np.interp(pos,r,estimate,left=0,right=0).astype('f4')


def evaluate(pair, point):
    m = line_mask(pair[0])
    raw = maxima(ridge_pair(pair),1,4)
    offers = dict(base=pick(raw),local=pick([p for p in raw if not m[p[1],p[0]]]))
    a = pair[0]
    adjusted = remove_line(a,m)
    for name,view in [('borrow',np.where(m,pair[1],a) if m.any() else a), ('profile',adjusted)]:
        offers[name] = offers['base'] if view is a else pick(maxima(ridge_pair(np.stack([view,pair[1]])),1,4))
    return dict({name:int(nearby(point,points,MATCH)) for name,points in offers.items()},
                **{name+'_n':len(points) for name,points in offers.items()},
                flag=int(m.any()),fit=int(adjusted is not a))


def run(folder,tile,results,samples,out):
    skip = {row['id'] for row,_ in read(samples,tile)}
    with (results/(tile+'-followup.csv')).open(encoding='utf-8') as fp:
        skip.update(rec['id'] for rec in csv.DictReader(fp))
    assert len(skip)==360
    entries,_,get=make(folder,tile)
    new = [(x,y) for x,y in entries if f"{tile}-{x:04d}-{y:04d}" not in skip]
    assert len(new)+len(skip)==len(entries)
    rng=np.random.default_rng(SEED+703+SLABS.index(tile))
    cases=[]
    for i,(key,pixels) in enumerate(get(new)):
        seed=int(rng.integers(1,2147483647))
        base=normalize(pixels[:,::-1,:])[0]
        phi,targets,_,_=add_features(pixels,{'seed':seed,'kind':1,'track':0})
        x,y=targets['B']
        grad=0.65*(i%2)*rng.choice([-1,1])
        width=rng.uniform(.95,1.85)
        height=rng.uniform(5.5,16)
        for near in (1,0):
            gap=rng.uniform(0,3) if near else rng.uniform(15,30)
            signed=gap*rng.choice([-1,1])
            while True:
                angle=rng.uniform(0,2*np.pi)
                u,v=np.cos(angle),np.sin(angle)
                offset=u*(x-63.5)+v*(y-63.5)+signed
                if abs(offset)<44:
                    break
            cross=u*(X-63.5)+v*(Y-63.5)-offset
            along=-v*(X-63.5)+u*(Y-63.5)
            line=height*(1+grad*along/90)*np.exp(-.5*(cross/width)**2)
            for version in VARIANTS:
                obs=np.stack([phi[0] if version in ('both','first') else base[0],
                              phi[1] if version in ('both','second') else base[1]])
                obs[0]+=line
                scores=evaluate(obs,(x,y))
                cases.append(dict(id=key,tile=tile,seed=seed,version=version,near=near,
                                  gradient=grad,gap=round(gap,4),angle=round(angle,6),
                                  offset=round(offset,6),width=round(width,6),height=round(height,6),
                                  xB=round(x,3),yB=round(y,3),**scores))
    writerows(out/(tile+'-profile.csv'),cases)
    print(tile,len(new),'new backgrounds',flush=True)
    return cases


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--results',type=Path,default=HERE/'results')
    p.add_argument('--samples',type=Path,default=HERE/'samples')
    a=p.parse_args()
    a.out.mkdir(exist_ok=True,parents=True)
    rows=list(chain.from_iterable(run(a.archive,t,a.results,a.samples,a.out) for t in SLABS))
    for near in (1,0):
        for version in VARIANTS:
            subset=[s for s in rows if s['near']==near and s['version']==version]
            print(near,version,len(subset),{k:sum(r[k] for r in subset) for k in METHODS})

