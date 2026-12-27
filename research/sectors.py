"""Compare four foreground treatments on new Roman backgrounds and known positions.
Only --download can contact the archive. The catalog must match the pinned file.
"""
import argparse
import csv
import hashlib
import json
import math
from pathlib import Path
import numpy as np
from PIL import Image
from archive import HERE,SOURCES,portion,read_strip
from detector import assign,blur
from external import SHA,BLOB,URL,center,crop
from isothermal import model
from rank import offers
from scenes import coords,make,SEED
from sector_fit import METHODS,variants
from signals import normalize
from study import writerows

NEW=json.loads((HERE/'sector-sources.json').read_text(encoding='utf8'))
TILE='C3'


def catalog(source):
    assert hashlib.sha256(source.read_bytes()).hexdigest()==SHA
    with source.open(encoding='utf8') as f:
        catalog=list(csv.DictReader(f))
    assert len(catalog)==440
    return [(row,*center(TILE,float(row['ra']),float(row['dec']))) for row in catalog]


def write_json(path,value):
    path.write_bytes((json.dumps(value,indent=1,allow_nan=False)+'\n').encode())


def sheet(path,views):
    # One identical display stretch across both visits and processing stages.
    shade=np.clip(.115+.35*np.arcsinh(np.vstack([np.hstack(v) for v in views])/3),0,1)
    Image.fromarray(np.uint8(np.round(255*shade))).save(path)


def overlap(x,y,cat):
    return any(abs(x+63.5-cx)<128 and abs(y+63.5-cy)<128 for _,cx,cy in cat)


def challenge(archive,cat,out,web,trained):
    cells,misses,patches=make(archive,TILE)
    eligible=[(x,y) for x,y in cells if not overlap(x,y,cat)]
    count=min(400,len(eligible))
    info=dict(grid=len(cells)+sum(misses.values()),exclusions=dict(misses),
              eligibleBeforeCatalog=len(cells),overlap=len(cells)-len(eligible),
              available=len(eligible),used=count,products=NEW)
    write_json(out/'sector-sample.json',info)
    print('Sample',count,'of',len(eligible),flush=True)
    rows=[]
    for i,(key,sky) in enumerate(patches(eligible[:count])):
        seed=SEED+5901+i
        for label,frame,truth,geo in model(sky,seed,i%2):
            views,centers=variants(frame)
            row=dict(id=key,order=i,seed=seed,line=i%2,condition=label,**geo,
                     centers='|'.join('' if p is None else f'{p[0]},{p[1]}' for p in centers))
            for name,image in views.items():
                points=offers(image,trained)[0]['full']
                found=assign(points,truth)
                row.update({name+'_outer':int('outer' in found),
                            name+'_inner':int('inner' in found),
                            name+'_pair':int(len(found)==2),
                            name+'_strict':int(len(assign(points,truth,4))==2),
                            name+'_n':len(points),name+'_xy':'|'.join(f'{x},{y}'for x,y,_ in points)})
            rows.append(row)
            if web and i==0 and label=='both':
                original=normalize(sky[:,::-1,:])[0]
                sheet(web/'sector-example.png',[original,views['raw'],views['median'],views['all'],views['guard']])
        if (i+1)%100==0:
            print(i+1,'simulated scenes complete',flush=True)
    assert len(rows)==5*count
    writerows(out/'sector-test.csv',rows)
    for label in ('both','first','second','neither','no_light'):
        group=[r for r in rows if r['condition']==label]
        print(label,'pair, strict, individual, proposals',
              [(m,*[sum(r[m+'_'+k]for r in group)for k in ('pair','strict')],
                sum(r[m+'_inner']+r[m+'_outer']for r in group),sum(r[m+'_n']for r in group)) for m in METHODS])


def describe(view):
    # Two approximate matching variables. Brightness after low-pass filtering,
    # and how much of the smoothed peak is left at a larger scale.
    avg=view.mean(axis=0)
    a=blur(avg,2.)
    i,j=np.unravel_index(np.argmax(a[52:76,52:76]),(24,24))
    y,x=int(i+52),int(j+52)
    peak=float(a[y,x])
    return [round(peak,5),round(float(blur(avg,5.)[y,x])/max(peak,1.e-5),5)]


def reference_pool(pair,cat,cells):
    # One peak per original 128-pixel grid square. Recenter a full crop,
    # reject known neighbors. Selection uses no detector proposals.
    pool=[]
    for x,y in cells:
        trial=crop(pair,x+63.5,y+63.5)
        if trial is None:
            continue
        avg=blur(trial[1].mean(axis=0),2.)
        i,j=np.unravel_index(np.argmax(avg[16:112,16:112]),(96,96))
        px,py=x+int(j)+16,y+127-int(i)-16
        if avg[i+16,j+16]<4 or any(math.hypot(px-cx,py-cy)<128 for _,cx,cy in cat):
            continue
        patch=crop(pair,px,py)
        if patch is not None:
            feat=describe(patch[1])
            if feat[0]>=4:
                pool.append((px,py,feat))
    return pool


def match(pool,feat):
    def dist(item):
        a,b=item[2]
        return (math.log(max(.1,feat[0])/a))**2+((b-feat[1])/.25)**2
    keep=[]
    for x,y,values in sorted(pool,key=dist):
        if all(math.hypot(x-u,y-v)>=128 for u,v,_ in keep):
            keep.append((x,y,values))
            if len(keep)==8:
                break
    return keep


def summarize(points,at,scale,radius):
    spots=[]
    for x,y,_ in points:
        arcsec=math.dist((x,y),at)*scale
        inside=bool(.5*radius<=arcsec<=1.5*radius) if radius else None
        angle=math.degrees(math.atan2(y-at[1],x-at[0]))
        spots.append(dict(x=x,y=y,arcsec=round(arcsec,6),angle=round(angle,5),inAnnulus=inside))
    apart=abs((spots[0]['angle']-spots[1]['angle']+180)%360-180) if len(spots)==2 else None
    one=any(p['inAnnulus'] for p in spots)
    two=apart is not None and apart>=120 and all(p['inAnnulus'] for p in spots)
    return dict(points=spots,one=one if radius else None,two=two if radius else None)


def report(sky,at,scale,radius,trained):
    views,centers=variants(sky)
    values=dict(centers=centers)
    for name,view in views.items():
        points=offers(view,trained)[0]['full']
        values[name]=summarize(points,at,scale,radius)
    return values,views


def actual(archive,cat,out,web,trained):
    cells,_,_=make(archive,TILE)
    y0,a=read_strip(archive,TILE+'0')
    y1,b=read_strip(archive,TILE+'1')
    assert y0==y1 and a.shape==b.shape
    pair=y0,a,b
    pool=reference_pool(pair,cat,cells)
    records=[]
    excluded=[]
    pixel=SOURCES[TILE+'0']['wcs']['pixel_scale_ref']*3600
    for row,cx,cy in cat:
        if not (-.5<=cx<a.shape[1]-.5 and y0-.5<=cy<y0+a.shape[0]-.5):
            continue
        key=row['code']
        patch=crop(pair,cx,cy)
        if patch is None:
            excluded.append(dict(code=key,reason='edge or incomplete coverage'))
            continue
        raw,view,origin,at=patch
        rad=float(row['einstein_radius']or 0)
        rad=rad if rad>0 else None
        result,views=report(view,at,pixel,rad,trained)
        feat=describe(view)
        controls=[]
        if rad:
            for px,py,values in match(pool,feat):
                _,test,_,test_at=crop(pair,px,py)
                obs=report(test,test_at,pixel,rad,trained)[0]
                controls.append(dict(x=px,y=py,features=values,**obs))
        record=dict(code=key,grade=row['score'],ra=float(row['ra']),dec=float(row['dec']),
                    einsteinArcsec=rad,origin=origin,center=at,features=feat,**result,controls=controls)
        if web:
            sheet(web/(key+'-views.png'),[views['raw'],views['guard']])
            p=web/(key+'.npy')
            np.save(p,raw.astype('<f4',copy=False),allow_pickle=False)
            record['file']=dict(bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest())
        records.append(record)
    report_data=dict(source=URL,gitBlob=BLOB,sha256=SHA,n=len(cat),section=TILE,
        bounds=dict(x=[0,a.shape[1]-1],y=[y0,y0+len(a)-1]),pixelArcsec=pixel,
        pool=len(pool),records=records,excluded=excluded)
    write_json(out/'sector-catalog.json',report_data)
    controls=[c for r in records for c in r['controls']]
    print(len(records),'eligible. Excluded',excluded,'Controls',len(controls),
          'distinct',len(set((c['x'],c['y']) for c in controls)))
    for m in METHODS:
        print(m,[(len([t for t in group if t[m]['one'] is not None]),
               sum(bool(t[m]['one']) for t in group),sum(bool(t[m]['two']) for t in group))
               for group in (records,controls)])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('source',type=Path,help='Pinned COWLS catalog')
    p.add_argument('out',type=Path)
    p.add_argument('--example-dir',type=Path)
    p.add_argument('--results',type=Path,default=HERE/'results')
    p.add_argument('--download',action='store_true',help='Download missing C3 ranges only, up to 84.3 MB')
    p.add_argument('--only',choices=('actual','simulation','both'),default='both')
    args=p.parse_args()
    SOURCES.update(NEW)
    entries=catalog(args.source)
    if args.download:
        args.archive.mkdir(exist_ok=True,parents=True)
        for key in NEW:
            portion(args.archive,key,True)
    trained=json.loads((args.results/'rank-model.json').read_text(encoding='utf8'))
    args.out.mkdir(exist_ok=True,parents=True)
    if args.example_dir:
        args.example_dir.mkdir(exist_ok=True,parents=True)
    inputs=(args.archive,entries,args.out,args.example_dir,trained)
    if args.only!='actual':
        challenge(*inputs)
    if args.only!='simulation':
        actual(*inputs)
