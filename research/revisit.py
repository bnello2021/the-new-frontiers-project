"""Reproduce the two-position measurement and anonymous display from pinned public data."""
from pathlib import Path
import argparse
import hashlib
import json
import math

import cv2 as cv
import numpy as np
from PIL import Image
from archive import unpack, retrieve, K
from detector import points, nearby, blur, d2
from signals import normalize

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / 'public'
FILES = WEB / 'review' / 'revisit'
SPEC = json.loads((ROOT / 'research/revisit-inputs.json').read_text(encoding='utf8'))
DATES = ['2026-10-07','2026-10-14','2026-10-29','2026-11-06']
ORDER = [1, 2, 0, 3]
N = 128

def digest(body):
    return hashlib.sha256(body).hexdigest()

def coord(case):
    return tuple(int(v) for v in case['id'].split('-')[1:])

def crop(case):
    return FILES / (case['id']+'.npy')

def fetch(out):
    """Use only chunks 8 and 9 of each later science array. Verify before saving."""
    if any(crop(c).exists() for c in SPEC['cases']):
        raise RuntimeError("Already available. Verify the existing samples before fetching.")
    frames = []
    transferred = 0
    for src in SPEC['observations']:
        def read_at(start, n):
            nonlocal transferred
            if transferred+n > 17_000_000:
                raise ValueError("Unexpected compressed size")
            for attempt in range(3):
                try:
                    result = retrieve(src, start, n)
                    transferred += len(result)
                    return result
                except (OSError, TimeoutError):
                    if attempt == 2:
                        raise
        start = src['position']
        raw = read_at(start, src['bytes'])
        assert digest(raw) == src['digest']
        print(src['name'],start,len(raw),digest(raw),flush=True)
        frames.append(unpack(raw, dict(start=8,chunks=2)))
    cache = []
    for c in SPEC['cases']:
        x,y=coord(c)
        a=np.stack([arr[y-y0:y-y0+N,x:x+N] for y0,arr in frames])
        assert a.shape == (2,N,N)
        assert digest(a[1].tobytes()) == c['november6SHA256']
        if c.get('october29SHA256'):
            assert digest(a[0].tobytes()) == c['october29SHA256']
        print(c['id'],c['role'],np.isfinite(a).sum(axis=(1,2)),digest(a[0].tobytes()))
        cache.append((crop(c),a))
    out.mkdir(exist_ok=True, parents=True)
    for file,a in cache:
        np.save(file,a,allow_pickle=False)
    print('Range bytes',transferred)

def data(c):
    old = WEB / 'cutouts' / (c['id']+'.npy')
    assert digest(old.read_bytes()) == c['octoberPairSHA256']
    pair = np.load(old, allow_pickle=False)
    more = np.load(crop(c), allow_pickle=False)
    assert digest(more[1].tobytes()) == c['november6SHA256']
    if 'october29SHA256' in c:
        assert digest(more[0].tobytes()) == c['october29SHA256']
    assert pair.dtype==more.dtype==np.dtype('<f4') and pair.shape==more.shape==(2,128,128)
    return np.concatenate((pair,more))[:,::-1,:]

def image_sheet():
    """Plot scalar arrays. Same scale within each candidate, both raw and smoothed."""
    w,h=1300,1372
    bg=(11,17,25)
    white=(241,244,250)
    ink=(178,195,208)
    aqua=(105,225,202)
    board=np.zeros((h,w,3),dtype='u1')
    board[:]=bg
    def label(txt,x,y,color=white,sz=.72,width=1):
        cv.putText(board,txt,(x,y),cv.FONT_HERSHEY_SIMPLEX,sz,color,width,cv.LINE_AA)
    label('POSITION CHECK     /     29 x 29 pixels per panel',31,37,aqua,.83,2)
    label('Ticks mark the requested center',850,37,ink,.72)
    for j,s in enumerate('1234'):
        label('View '+s,219+297*j,84,white,.74,2)
    for i,c in enumerate([v for v in SPEC['cases'] if v['role']=='target']):
        cube=data(c)
        x,y=c['x'],c['y']
        sky=np.median(cube,axis=(1,2),keepdims=True)
        scale=np.median(normalize(cube)[1])
        v=(cube-sky)/scale
        for k in range(2):
            yy=103+i*624+k*294
            label('K' if i==0 else 'R',27,yy+104,aqua,1.02,2)
            label('Native' if k==0 else 'Blur',16,yy+146,ink,.6)
            for j,src in enumerate(ORDER):
                im=blur(v[src],1.0) if k else v[src]
                a=im[y-14:y+15,x-14:x+15]
                assert a.shape==(29,29) and np.isfinite(a).all()
                stretched=np.rint(86+54*np.arcsinh(a/1.85))
                assert stretched.min()>0 and stretched.max()<255
                val=stretched.astype('u1')
                xx=106+297*j
                pane=np.repeat(np.repeat(val,9,0),9,1)
                board[yy:yy+261,xx:xx+261,:]=pane[:,:,None]
                for t in [-1,1]:
                    for dim in (0,1):
                        def pos(d):
                            return (xx+130+(d*t if dim else 0),yy+130+(0 if dim else d*t))
                        cv.line(board,pos(135),pos(119),aqua,2,cv.LINE_AA)
    label('Below each native view is the same array smoothed with a one-pixel Gaussian. No central marks.',31,1350,ink,.67)
    return Image.fromarray(board)

def write_sheet():
    image_sheet().save(FILES/'field.png',compress_level=9)
    print('Sheet',digest((FILES/'field.png').read_bytes()))

def aperture(a,x,y,r):
    yy,xx=np.mgrid[-11:12,-11:12]
    d=xx*xx+yy*yy
    v=a[y-11:y+12,x-11:x+12].astype('f8')
    sky=np.median(v[(d>=7**2)&(d<=11**2)])
    return float(np.sum(v[d<=r*r]-sky))

def rounded(value):
    return round(float(value),7)

def measure(a,x,y):
    v=normalize(a[None])[0][0]
    q=(x,y)
    z=blur(v,1.25)-blur(v,6.5)
    peaks=points(v)
    top=min(peaks,key=lambda p:d2(p,q),default=None)
    yy,xx=np.mgrid[:N,:N]
    inner=np.where((xx-x)**2+(yy-y)**2<=9,z,-np.inf)
    cy,cx=map(int,np.unravel_index(inner.argmax(),inner.shape))
    grid=[(u,w) for w in range(12,117,8) for u in range(12,117,8) if (x-u)**2+(y-w)**2>=225]
    measurements={}
    for r in (2,3,4):
        vals=np.array([aperture(a,u,w,r) for u,w in grid])
        med=np.median(vals)
        scatter=1.4826*np.median(np.abs(vals-med))
        flux=aperture(a,x,y,r)
        measurements[str(r)]=dict(sum=rounded(flux),localMedian=rounded(med),scatter=rounded(scatter),
            relativeToScatter=round(float((flux-med)/scatter),2) if scatter>0 else None)
    return dict(peakMatch=nearby(q,peaks),maxResponse=rounded(z[cy,cx]),localOffset=[cx-x,cy-y],
        nearestPeak=([top[0]-x,top[1]-y] if top else None),distance=round(math.sqrt(d2(top,q)),3) if top else None,
        gridSamples=len(grid),apertures=measurements)

def array_ref(file):
    body=file.read_bytes()
    return dict(path='/'+file.relative_to(WEB).as_posix(),bytes=len(body),sha256=digest(body))

def measurements():
    records=[]
    it=iter('KR')
    for n,c in enumerate(SPEC['cases']):
        label=next(it) if c['role']=='target' else 'C'+str(1+sum(t['role']=='comparison' for t in records))
        record=dict(label=label,**{k:c[k] for k in ('role','id','ra','dec','x','y')},
            inputs=[array_ref(WEB/'cutouts'/(c['id']+'.npy')),array_ref(crop(c))],epochs=[])
        for j,one in enumerate(data(c)):
            eligible=np.isfinite(one).all() and np.median(np.abs(one-np.median(one)))>0
            record['epochs'].append(dict(date=DATES[j],view=ORDER.index(j)+1,
                **(measure(one,c['x'],c['y']) if eligible else {'exclusion':'missing or flat'})))
        records.append(record)
    return records

def build():
    records=measurements()
    sheet=array_ref(FILES/'field.png')
    if not np.array_equal(np.asarray(Image.open(FILES/'field.png')),np.asarray(image_sheet())):
        raise ValueError('The saved review sheet differs from the pinned pixels')
    reviews=json.loads((ROOT/'research/reviews/positions.json').read_text(encoding='utf8'))
    assert reviews['sha256']==sheet['sha256']
    assert reviews['promptSha256']==digest((FILES/'instructions.txt').read_bytes())
    import re
    for model in reviews['reviewers']:
        model['votes']={}
        for label in 'KR':
            row=next(s for s in model['response'].splitlines() if s.startswith(label+' |'))
            votes=dict(re.findall(r'([1-4]):([YNU])\b',row))
            assert len(votes)==4
            model['votes'][label]=[votes[str(ORDER.index(j)+1)] for j in range(4)]
    targets=[c for c in records if c['role']=='target']
    agree=sum(reviews['reviewers'][0]['votes'][k][j]==reviews['reviewers'][1]['votes'][k][j] for k in 'KR' for j in range(4))
    result=dict(run='R18',observatory='roman',program='1084',band='F158',tile='261p72x35y65',
        scope='Unmodified Roman coadds. Two selected positions, three comparison positions. No simulated sources.',
        dates=DATES,viewOrder=[DATES[i] for i in ORDER],
        products=[*map(lambda k:json.loads((ROOT/'research/sources.json').read_text(encoding='utf8'))[k]['name'],['P10','P11']),
                  *[s['name'] for s in SPEC['observations']]],
        counts=dict(positions=len(targets),comparisonPositions=len(records)-len(targets),viewJudgments=8,agreed=agree,
            eligibleTargetEpochs=sum('exclusion' not in t for c in targets for t in c['epochs'])),
        method='Measurements in chronological order. Array files each contain two dates in source row order. Reverse the row axis for display. Offsets are right and down from the original position. Peak rule uses a normalized difference of Gaussians at 1.25 and 6.5 pixels, threshold 3.25, local maximum within 5 pixels on both axes and a 3-pixel matching radius.',
        aperture='Background-subtracted sums in native array units, 2, 3 or 4 pixels in radius. Sky is the median from radii 7 through 11. Scatter is 1.4826 times MAD across other local apertures at grid spacing 8 and at least 15 pixels from the target. The ratio subtracts their median. It is not a signal-to-noise measurement or a calibrated flux uncertainty.',
        display='29 x 29 pixels, fixed stretch by position. Upper panels use native samples. Lower panels show the same data smoothed with a one-pixel Gaussian. No clipping. Tick marks indicate the center.',
        limitations='Selected cases, correlated backgrounds, unequal exposures, no per-exposure masks or PSF fits. The reviewers share the same pixels. Agreement does not establish a source, variability or the physical cause of a streak.',
        records=records,blindInputs=[sheet,array_ref(FILES/'instructions.txt')],reviews=reviews)
    text=json.dumps(result,indent=2,ensure_ascii=False,allow_nan=False)+'\n'
    return text

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download',action='store_true',help='Only for missing files. Retrieves 16.85 MB of verified image ranges.')
    parser.add_argument('--write',action='store_true',help='Write the measured JSON after checking the locked sheet and prompt')
    opts=parser.parse_args()
    if opts.download:
        fetch(FILES)
    output=WEB/'data/revisit.json'
    content=build()
    if opts.write:
        output.write_text(content,encoding='utf8',newline='\n')
    elif content!=output.read_text(encoding='utf8'):
        raise ValueError('Numerical or review summary differs')
    print('Verified R18 data, sheet and reviewer votes.')
