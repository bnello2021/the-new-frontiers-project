"""Recheck R18 against five additional products and the input masks at K and R.

Offline. Read the published image pairs unchanged. Use the November 6 comparison
positions at every epoch to test transfer, without tuning them on the extra data.
"""
from datetime import datetime
from hashlib import sha256
from pathlib import Path
import argparse
import json
import math
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
INDEX=ROOT/'public/data/r18-inputs.json'
OUTPUT=ROOT/'public/data/r18-followup.json'
Y,X=np.mgrid[:128,:128]
LABELS=('K','R')

def number(x):
    return round(float(x),6)

def aperture(image,x,y):
    d=np.hypot(X-x,Y-y)
    a=d<=3
    b=(d>=7)&(d<=11)
    if not np.isfinite(image[a|b]).all():
        raise ValueError('Missing pixels affect a measurement')
    return float((image[a]-np.median(image[b])).sum())

def contributors(planes,names):
    # Native Roman context plane p records input 32*p+i in bit i, starting at 0.
    y,x=np.mgrid[-32:33,-32:33]
    indices=np.arange(len(names))
    assert len(planes)==(len(names)+31)//32
    for p,z in enumerate(planes):
        assert int(z.max()) < 1<<min(32,len(names)-32*p)
    flags=(planes[indices//32]>>(indices%32).astype(np.uint32)[:,None,None])&1
    def support(region):
        unique,counts=np.unique(flags[:,region].T,axis=0,return_counts=True)
        return [dict(files=[names[i] for i in np.flatnonzero(row)],pixels=int(n))
                for row,n in zip(unique,counts)]
    d=np.hypot(x,y)
    return dict(aperture=support(d<=3),background=support((d>=7)&(d<=11)))

def compare(first,second,steps):
    changes=first-second
    def fit(n):
        design=np.c_[np.ones(len(steps)-n),steps[n:]]
        pred=np.linalg.lstsq(design,changes[1+n:],rcond=None)[0][0]
        return dict(estimate=number(pred),residual=number(changes[0]-pred))
    return dict(observed=number(changes[0]),allSeven=fit(0),withoutNearest=fit(1))

def build():
    source=json.loads(INDEX.read_bytes())
    for name,spec in source['files'].items():
        data=(ROOT/name).read_bytes()
        if len(data)!=spec['bytes'] or sha256(data).hexdigest()!=spec['sha256']:
            raise ValueError('Changed input '+name)
    extra=np.load(ROOT/source['additional'],allow_pickle=False)
    masks=np.load(ROOT/source['context'],allow_pickle=False)
    star=json.loads((ROOT/'public/data/star-check.json').read_bytes())
    control=star['controls']['rows']
    steps=[p['step'] for p in control]
    angle=math.radians(star['bands'][-1]['angleDegrees'])
    r=source['positions']['R']
    centers=[(r['x']+step*math.cos(angle),r['y']+step*math.sin(angle)) for step in steps]
    assert all(abs(x-p['x'])<.001 and abs(y-p['y'])<.001 for (x,y),p in zip(centers,control))
    visits=[]
    contrasts=[]
    for obs in source['observations']:
        row={k:obs[k] for k in ('product','archive','startUTC','endUTC','sample')}
        for index,label in enumerate(LABELS):
            pos=source['positions'][label]
            if 'arrays' in obs:
                ref=obs['arrays'][label]
                image=np.load(ROOT/ref['path'],allow_pickle=False)[ref['plane']]
            else:
                image=extra[obs['additionalIndex'],index]
            image=image[::-1].astype(float)
            value=aperture(image,pos['x'],pos['y'])
            result=dict(nativeSum=number(value),missingInWindow=int((~np.isfinite(image)).sum()),missingInMeasurement=0)
            if 'contextIndex' in obs:
                i=obs['contextIndex']
                files=obs['contributingFiles']
                result['inputs']=contributors(masks[i:i+(len(files)+31)//32,index],files)
            if label=='R':
                values=[aperture(image,x,y) for x,y in centers]
                contrasts.append(np.array([value]+values))
                result['controls']=[number(v) for v in values]
            row[label]=result
        visits.append(row)
    assert len(visits)==9
    base,next_visit=visits[-2:]
    assert all(t['startUTC'].startswith('2026-11-06') for t in visits[-2:])
    gap=(datetime.fromisoformat(next_visit['startUTC'])-datetime.fromisoformat(base['endUTC'])).total_seconds()
    original=[i for i,t in enumerate(visits) if t['sample']=='R18']
    assert [visits[i]['R']['nativeSum'] for i in original]==star['target']['sums']
    assert len(original)==4 and original[-1]==len(visits)-2
    check=compare(contrasts[original[-1]],contrasts[original[-2]],steps)
    assert abs(check['allSeven']['estimate']-star['extrapolation']['predictedAtR'])<2e-6
    reference=original[0]
    additional=[dict(product=visits[i]['product'],**compare(v,contrasts[reference],steps))
                for i,v in enumerate(contrasts) if i not in original]
    def rms(values):
        return number(np.sqrt(np.mean(np.square(values))))
    return dict(context='R18',input='/data/r18-inputs.json',inputSha256=sha256(INDEX.read_bytes()).hexdigest(),
        scope='Exploratory checks on products already inspected. Each sum is in native array units in a radius of three output pixels, after subtracting the median in the 7 to 11 pixel ring.',
        visits=visits,original=check,november=dict(gapSeconds=gap,firstMinusSecond=compare(contrasts[-2],contrasts[-1],steps)),
        transfer=dict(reference=visits[reference]['product'],additional=additional,
            rmsRaw=rms([x['observed'] for x in additional]),
            rmsAdjusted=rms([x['allSeven']['residual'] for x in additional]),
            rmsWithoutNearest=rms([x['withoutNearest']['residual'] for x in additional])),
        limits='Product windows do not time an event between them. Input sets, depth and backgrounds differ. The reference and controls have measurement error. Overlapping pixels and model selection prevent a calibrated variability bound. Do not apply this adjustment across dates automatically.')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write',action='store_true')
    args=parser.parse_args()
    result=build()
    output=json.dumps(result,ensure_ascii=False,allow_nan=False,separators=(',',':'))+'\n'
    if args.write:
        OUTPUT.write_text(output,encoding='utf8',newline='\n')
    elif OUTPUT.read_text(encoding='utf8')!=output:
        raise ValueError('Follow-up measurements differ from the saved evidence')
    print('R18 November products',result['november'])
    print('RMS',*[v for k,v in result['transfer'].items() if k.startswith('rms')])
