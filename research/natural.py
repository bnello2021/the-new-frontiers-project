"""Exploratory transfer check on observed bright linear structures. See natural-plan.md."""
import csv
import json
import argparse
from pathlib import Path
from itertools import chain
import numpy as np
import cv2 as cv
from PIL import Image
from signals import X,Y,normalize
from scenes import make,SEED,SLABS,coords
from detector import line_mask
from profile_test import evaluate,VARIANTS,METHODS
from study import writerows,HERE


def get_point(eligible,rng):
    y,x=np.where(eligible)
    if not len(x):
        return None
    j=rng.integers(0,len(x))
    return int(x[j]),int(y[j])


def run(folder,tile,results,imgs):
    with (results/(tile+'-native.csv')).open(encoding='utf8') as fp:
        flagged={row['id']:row for row in csv.DictReader(fp) if row['flag']=='1'}
    entries,_,get=make(folder,tile)
    ids=[(x,y) for x,y in entries if f'{tile}-{x:04d}-{y:04d}' in flagged]
    assert len(ids)==len(flagged)
    rng=np.random.default_rng(SEED+907+SLABS.index(tile))
    inside=(X>=18)&(X<=109)&(Y>=18)&(Y<=109)
    trials=[]
    cards=[]
    for key,pixels in get(ids):
        src=flagged[key]
        obs,noise=normalize(pixels[:,::-1,:])
        m=line_mask(obs[0])
        assert m.any() and m.sum()==int(src['masked_px'])
        dist=cv.distanceTransform(m.astype('uint8'),cv.DIST_L2,cv.DIST_MASK_PRECISE)
        outward=cv.distanceTransform((~m).astype('uint8'),cv.DIST_L2,cv.DIST_MASK_PRECISE)
        hit=get_point(inside&(dist>=3),rng) or get_point(inside&m,rng)
        far=get_point(inside&(outward>=15)&(outward<=30),rng)
        if not hit or not far:
            print('Incomplete pair',key,'on mask',hit,'away',far)
        theta=rng.uniform(-np.pi,np.pi)
        radius=rng.uniform(13,27)
        width=rng.uniform(1.4,2.1)
        std=rng.uniform(5,8.2)
        amp=rng.uniform(3,8)
        for near,point in ((1,hit),(0,far)):
            if point is None:
                continue
            x,y=point
            u=(X-x)*np.cos(theta)+(Y-y)*np.sin(theta)+radius
            v=(Y-y)*np.cos(theta)-(X-x)*np.sin(theta)
            z=((np.hypot(u,v)-radius)/width)**2+(np.arctan2(v,u)*radius/std)**2
            shape=np.exp(-.5*z)*amp*np.sqrt(noise[0]*noise[1])
            for version in VARIANTS:
                altered=obs.copy()
                if version in ('both','first'):
                    altered[0]+=shape/noise[0]
                if version in ('both','second'):
                    altered[1]+=shape/noise[1]
                trials.append(dict(id=key,tile=tile,version=version,near=near,xB=x,yB=y,
                                   theta=round(theta,6),radius=round(radius,6),width=round(width,6),
                                   length=round(std,6),amplitude=round(amp,6),**evaluate(altered,point)))
        if imgs:
            # Display only, on original data. Separate lossless binary mask.
            shade=np.clip(.115+.35*np.arcsinh(obs/3),0,1)
            Image.fromarray(np.uint8(np.round(np.hstack(shade)*255))).save(imgs/(key+'.png'))
            Image.fromarray(m).save(imgs/(key+'-mask.png'))
        reviews=[]
        for row in src['xy_repeat'].split('|'):
            if row:
                x,y,ok=map(int,row.split(','))
                _,x0,y0=key.split('-')
                ra,dec=coords(tile,int(x0)+x,int(y0)+127-y)
                reviews.append(dict(x=x,y=y,repeat=bool(ok),ra=ra,dec=dec))
        cards.append(dict(id=key,ra=float(src['ra']),dec=float(src['dec']),section=tile,proposals=reviews,
                          maskedPixels=int(m.sum()),paired=bool(hit and far),on=hit,away=far))
    return trials,cards


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--results',type=Path,default=HERE/'results')
    p.add_argument('--public',type=Path,help="Write PNGs and metadata under the website's public directory")
    a=p.parse_args()
    a.out.mkdir(exist_ok=True,parents=True)
    imgs=a.public/'cutouts' if a.public else None
    if imgs:
        imgs.mkdir(exist_ok=True,parents=True)
        (a.public/'data').mkdir(exist_ok=True,parents=True)
    trials=[]
    cards=[]
    for t in SLABS:
        rows,views=run(a.archive,t,a.results,imgs)
        trials+=rows
        cards+=views
    writerows(a.out/'natural.csv',trials)
    if imgs:
        (a.public/'data/flags.json').write_bytes((json.dumps(cards,separators=(',',':'))+'\n').encode())
    for near in (1,0):
        for version in VARIANTS:
            subset=[s for s in trials if s['near']==near and s['version']==version]
            print(near,version,len(subset),{k:sum(r[k] for r in subset) for k in METHODS+('fit',)})

