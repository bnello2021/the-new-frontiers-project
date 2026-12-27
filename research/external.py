"""Look up fixed COWLS positions on unmodified Roman pixels. See external-plan.md."""
from pathlib import Path
import argparse
import math
import csv
import json
import hashlib
import numpy as np
from PIL import Image
from archive import read_strip, HERE, SOURCES
from scenes import coords
from signals import normalize
from rank import HOLD,offers

SHA='bede855693aeac7a6b4ef4cec23240f78f96d2d2055b57a4533aa92e9cb928d3'
BLOB='9adb3d9b19944312610538036d0e17f6bcfe170b'
URL='https://github.com/Jammy2211/COWLS_COSMOS_Web_Lens_Survey/blob/main/catalogue.csv'


def center(section,ra,dec):
    w=SOURCES[section+'0']['wcs']
    scale=math.radians(w['pixel_scale_ref'])
    a=math.radians(ra-w['ra_ref'])
    d=math.radians(dec)
    d0=math.radians(w['dec_ref'])
    z=math.sin(d0)*math.sin(d)+math.cos(d0)*math.cos(d)*math.cos(a)
    x=w['x_ref']-math.cos(d)*math.sin(a)/z/scale
    y=w['y_ref']+(math.cos(d0)*math.sin(d)-math.sin(d0)*math.cos(d)*math.cos(a))/z/scale
    back=coords(section,x,y)
    assert max(abs(back[0]-ra),abs(back[1]-dec))<1e-7
    return x,y


def crop(pair,cx,cy):
    start,a,b=pair
    x0=int(round(cx-63.5))
    y0=int(round(cy-63.5))
    if x0<0 or x0+128>a.shape[1] or y0<start or y0+128>start+a.shape[0]:
        return None
    sky=np.stack([t[y0-start:y0-start+128,x0:x0+128]for t in (a,b)])
    if not np.isfinite(sky).all():
        return None
    try:
        scaled,_=normalize(sky[:,::-1,:])
    except ValueError:
        return None
    return (sky,scaled,[x0,y0],[cx-x0,y0+127-cy])


def evaluate(scaled,trained,pixel,at,radius):
    arms,_=offers(scaled,trained)
    result={}
    for m in ('base','full'):
        positions=[]
        for x,y,_ in arms[m]:
            d=math.dist((x,y),at)*pixel
            hit=bool(.5*radius<=d<=1.5*radius) if radius else None
            positions.append(dict(x=x,y=y,arcsec=round(d,6),inAnnulus=hit))
        result[m]=positions
    return result


def run(archive,source,out,web,results):
    assert hashlib.sha256(source.read_bytes()).hexdigest()==SHA
    with source.open(encoding='utf8') as f:
        table=list(csv.DictReader(f))
    assert len(table)==440
    trained=json.loads((results/'rank-model.json').read_text(encoding='utf8'))
    seen=set()
    records=[]
    bounds=[]
    excluded=[]
    for section in HOLD:
        y0,a=read_strip(archive,section+'0')
        y1,b=read_strip(archive,section+'1')
        assert y0==y1 and a.shape==b.shape
        pix=SOURCES[section+'0']['wcs']['pixel_scale_ref']*3600
        bounds.append(dict(section=section,x=[0,a.shape[1]-1],y=[y0,y0+a.shape[0]-1],pixelArcsec=pix))
        for t in table:
            name=t['code']
            if name in seen:
                continue
            ra,dec=float(t['ra']),float(t['dec'])
            x,y=center(section,ra,dec)
            if not (-.5<=x<a.shape[1]-.5 and y0-.5<=y<y0+a.shape[0]-.5):
                continue
            patch=crop((y0,a,b),x,y)
            if patch is None:
                excluded.append(dict(section=section,code=name,reason='edge or incomplete coverage'))
                continue
            seen.add(name)
            raw,display,origin,at=patch
            radius=float(t.get('einstein_radius') or 0)
            radius=radius if radius>0 else None
            known=evaluate(display,trained,pix,at,radius)
            controls=[]
            for i in (-160,0,160):
                for j in (-160,0,160):
                    if i==j==0:
                        continue
                    other=crop((y0,a,b),x+i,y+j)
                    if other:
                        controls.append(dict(dx=i,dy=j,**evaluate(other[1],trained,pix,other[3],radius)))
            record=dict(code=name,section=section,ra=ra,dec=dec,grade=t['score'],votes=t['ranking'],
                        einsteinArcsec=radius,origin=origin,center=[round(v,6)for v in at],**known,controls=controls)
            if web:
                web.mkdir(exist_ok=True,parents=True)
                shade=np.clip(.115+.35*np.arcsinh(display/3),0,1)
                Image.fromarray(np.uint8(np.round(np.hstack(shade)*255))).save(web/(name+'.png'))
                p=web/(name+'.npy')
                np.save(p,raw.astype('<f4',copy=False),allow_pickle=False)
                record.update(file=dict(bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest()))
            records.append(record)
            print(name,known,'controls',len(controls))
            for m in ('base','full'):
                print(m,'control hits',sum(any(p['inAnnulus'] for p in c[m])for c in controls))
    report=dict(source=URL,gitBlob=BLOB,sha256=SHA,n=len(table),sections=bounds,records=records,excluded=excluded)
    out.mkdir(exist_ok=True,parents=True)
    (out/'external.json').write_bytes((json.dumps(report,indent=1)+'\n').encode())
    print(len(records),'eligible, exclusions',excluded)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('source',type=Path,help='The published COWLS catalogue.csv')
    p.add_argument('out',type=Path)
    p.add_argument('--example-dir',type=Path)
    p.add_argument('--results',type=Path,default=HERE/'results')
    a=p.parse_args()
    run(a.archive,a.source,a.out,a.example_dir,a.results)
