"""A deliberately simple lens family. See external-plan.md. No additional data transfer."""
import argparse
import csv
import json
from pathlib import Path

import numpy as np
from detector import blur, assign
from scenes import SEED, make, SLABS
from rank import HOLD, offers
from study import HERE, writerows
from signals import X,Y,normalize


def model(sky,seed,line,*,fixed_radius=None):
    rng=np.random.default_rng(seed)
    obs,noise=normalize(sky[:,::-1,:])
    flux=np.sqrt(noise[0]*noise[1])
    x0,y0=map(float,rng.uniform(56,72,2))
    r=float(rng.uniform(14,26))
    if fixed_radius is not None:
        # Keep all subsequent random draws paired to the original simulation.
        r=float(fixed_radius)
    b=r*rng.uniform(.12,.46)
    sigma=rng.uniform(1.1,2.4)
    brightness=rng.uniform(3,12)
    angle=rng.uniform(0,2*np.pi)
    ux,uy=np.cos(angle),np.sin(angle)
    centers={'outer':(x0+(r+b)*ux,y0+(r+b)*uy),'inner':(x0+(b-r)*ux,y0+(b-r)*uy)}
    assert min(min(x,y,127-x,127-y) for x,y in centers.values())>=10
    x,y=X-x0,Y-y0
    # Image-plane ray mapping beta = theta - R * theta / |theta|. In a
    # circular SIS the two image centers map back to the same source.
    radial=1-r/np.maximum(np.hypot(x,y),1e-6)
    distance=(x*radial-b*ux)**2+(y*radial-b*uy)**2
    source=brightness*np.exp(-.5*distance/sigma**2)
    light_angle=rng.uniform(0,np.pi)
    q=rng.uniform(.55,1)
    scale=rng.uniform(3,8)
    a,c=np.cos(light_angle),np.sin(light_angle)
    elliptical=np.hypot(x*a+y*c,(x*c-y*a)/q)
    foreground=rng.uniform(15,65)*np.exp(-elliptical/scale)
    def psf(v):
        return np.stack([blur(v.astype('f4'),s)*flux/n for n,s in zip(noise,(1.15,1.4))])
    lens=psf(source)
    galaxy=psf(foreground)
    if line:
        theta=rng.uniform(0,np.pi)
        d=(X-63.5)*np.cos(theta)+(Y-63.5)*np.sin(theta)-rng.uniform(-29,29)
        obs[0]+=np.exp(-.5*(d/rng.uniform(.95,1.85))**2)*rng.uniform(5.5,16)
    geom=dict(x=round(x0,6),y=round(y0,6),radius=round(r,6),offset=round(b,6),
              sigma=round(sigma,6),amplitude=round(brightness,6),angle=round(angle,8))
    for label,flags in [('both',(1,1)),('no_light',(1,1)),('first',(1,0)),('second',(0,1)),('neither',(0,0))]:
        frame=obs+lens*np.array(flags,dtype='f4')[:,None,None]
        if label!='no_light':
            frame+=galaxy
        yield label,frame,centers,geom


def run(archive,output,results,web=None):
    trained=json.loads((results/'rank-model.json').read_text(encoding='utf8'))
    chosen=set()
    for section in HOLD:
        with (results/(section+'-profile.csv')).open(encoding='utf8') as f:
            chosen.update(t['id'] for t in csv.DictReader(f))
    assert len(chosen)==409
    ids=sorted(chosen)[:400]
    test=[]
    for section in HOLD:
        coords=[tuple(map(int,item.split('-')[1:])) for item in ids if item[:2]==section]
        _,_,crop=make(archive,section)
        for key,sky in crop(coords):
            i=ids.index(key)
            seed=SEED+3901+i
            for version,frame,truth,geom in model(sky,seed,i%2):
                arms,_=offers(frame,trained)
                row=dict(id=key,section=section,seed=seed,line=i%2,condition=version,**geom)
                for k,points in arms.items():
                    hits=assign(points,truth)
                    row.update({k+'_outer':int('outer'in hits),k+'_inner':int('inner'in hits),
                                k+'_pair':int(len(hits)==2),k+'_strict':int(len(assign(points,truth,4))==2),
                                k+'_xy':'|'.join(f'{x},{y}'for x,y,_ in points)})
                test.append(row)
                if web and i==0 and version=='both':
                    from PIL import Image
                    original=normalize(sky[:,::-1,:])[0]
                    display=np.vstack((np.hstack(original),np.hstack(frame)))
                    values=np.clip(.115+.35*np.arcsinh(display/3),0,1)
                    web.mkdir(exist_ok=True,parents=True)
                    Image.fromarray(np.uint8(np.round(values*255))).save(web/'isothermal.png')
        print('Finished',section,flush=True)
    assert len(test)==2000
    output.mkdir(exist_ok=True,parents=True)
    writerows(output/'isothermal.csv',test)
    for cond in ('both','no_light','first','second','neither'):
        rows=[r for r in test if r['condition']==cond]
        print(cond,'outer, inner, both, strict',[(name,*[sum(r[name+'_'+k]for r in rows)for k in ('outer','inner','pair','strict')])
                                 for name in ('base','raw','full')],
               'gain/loss',sum(r['full_pair']>r['base_pair']for r in rows),
               sum(r['full_pair']<r['base_pair']for r in rows))


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--results',type=Path,default=HERE/'results')
    p.add_argument('--example-dir',type=Path)
    q=p.parse_args()
    run(q.archive,q.out,q.results,q.example_dir)
