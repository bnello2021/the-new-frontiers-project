"""W37. Predict a straight feature without reading the central disk. Offline NumPy replay."""
from pathlib import Path
from hashlib import sha256
from itertools import product
from urllib.parse import urlsplit
import argparse
import json
import os

os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['MKL_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
import numpy as np

ROOT=Path(__file__).resolve().parent.parent
WEB=ROOT/'public'
PLAN='16907d78723a3c61643cb37c9746a1b136d4ad3b08828811e12b0f0ca8f93d8b'
DRAFT='5bbe8b662b66e2a57c9764e908f6e13d1b3ac417'
Y,X=np.mgrid[-14:15,-14:15]
R2=X*X+Y*Y
CORE=R2<=25
AP=R2<=9
RING=(R2>=49)&(R2<=121)
TRAIN=(R2>81)&(R2<=196)
TEST=(R2>25)&(R2<=81)
KERNEL=np.exp(-.5*R2/(1.25**2))*CORE
KERNEL/=KERNEL.sum()
HYPOTHESES=list(product(range(0,180,2),range(-5,6),[1,2,3]))
def read(file):
    return json.loads((ROOT/file).read_text('utf8'))

def checksum(file):
    return sha256((ROOT/file).read_bytes()).hexdigest()

def inputs():
    if checksum('research/streak-plan.md')!=PLAN:
        raise ValueError('Review the analysis plan before running')
    pinned=read('research/audit-inputs.json')['W37']
    current={'public'+urlsplit(row['url']).path:row['sha256'] for row in read('public/packets/W37.json')['inputs']}
    if len(current)!=11 or pinned!=current:
        raise ValueError('W37 input list changed')
    for key,value in pinned.items():
        if checksum(key)!=value:
            raise ValueError('Input changed: '+key)
    return pinned

def f(n):
    return round(float(n),9)

def mad(v):
    return 1.4826*np.median(np.abs(v-np.median(v)))

def stripe(degrees,offset,width,x=X,y=Y):
    theta=np.deg2rad(degrees)
    u,v=np.cos(theta),np.sin(theta)
    # Make points on exact horizontal, vertical or diagonal axes unambiguous.
    left=(u*x+v*y)<-1e-10
    dist=np.abs(y*u-x*v-offset)
    prof=np.exp(-.5*(dist/width)**2)
    return prof,dist,left

def filters():
    # Prepared only on training pixels. Each half projects out its own mean.
    dims=(len(HYPOTHESES),int(TRAIN.sum()))
    a,b=np.empty(dims),np.empty(dims)
    x,y=X[TRAIN],Y[TRAIN]
    for i,params in enumerate(HYPOTHESES):
        t,_,left=stripe(*params,x,y)
        for matrix,half in [(a,left),(b,~left)]:
            c=half*(t-t[half].mean())
            matrix[i]=c/np.linalg.norm(c)
    return a,b

def select(blocks,bank):
    # A column per window. Matrix multiplication shares the same geometry across checks.
    outer=blocks[:,TRAIN]
    median=np.median(outer,axis=1,keepdims=True)
    scale=1.4826*np.median(np.abs(outer-median),axis=1,keepdims=True)
    z=np.clip((outer-median)/np.where(scale>0,scale,1),-4,4)
    scores=np.minimum(bank[0]@z.T,bank[1]@z.T)
    indices=np.argmax(scores,axis=0)
    values=scores[indices,np.arange(len(indices))]
    return [(HYPOTHESES[k],v) if s>0 else (None,0.) for k,v,s in zip(indices,values,scale[:,0])]

def predict(block,choice,keep=False):
    params,score=choice
    result={'accepted':False,'score':f(score)}
    def reject(reason):
        result['reason']=reason
        return result,np.zeros_like(block)
    if params is None:
        return reject('flat training annulus')
    angle,offset,width=params
    shape,dist,left=stripe(*params)
    bg=TRAIN&(dist>=2.5*width)
    fit=TRAIN&(dist<=width)
    test=TEST&(dist<=1.5*width)
    halves=(left,~left)
    result.update(angle=angle,offset=offset,width=width,skyPixels=int(bg.sum()),
                  fitPixels=[int(np.count_nonzero(fit&m)) for m in halves],
                  testPixels=[int(np.count_nonzero(test&m)) for m in halves])
    if keep:
        codes=np.full(X.shape,'.',dtype='<U1')
        codes[CORE]='H'
        codes[TRAIN]='t'
        codes[TEST]='v'
        codes[bg]='s'
        codes[fit&left]='A'
        codes[fit&~left]='B'
        codes[test&left]='a'
        codes[test&~left]='b'
        result['mask']=[''.join(row) for row in codes]
    if min([result['skyPixels']]+result['fitPixels']+result['testPixels'])<5:
        return reject('insufficient support')
    sky=np.median(block[bg])
    null=np.median(block[TRAIN])
    heights=[np.median((block[q]-sky)/shape[q]) for q in (fit&left,fit&~left)]
    amp=min(heights)
    result.update(background=f(sky),trainingMedian=f(null),wingHeights=list(map(f,heights)),height=f(amp))
    if score<=0 or amp<=0:
        return reject('nonpositive contrast')
    prediction=amp*shape
    errors=[]
    wins=[]
    for q in (test&left,test&~left):
        original=np.median(np.abs(block[q]-null))
        model=np.median(np.abs(block[q]-sky-prediction[q]))
        errors.append({'constant':f(original),'line':f(model)})
        wins.append(bool(model<original))
    result.update(errors=errors,improved=wins)
    if not all(wins):
        return reject('prediction failed on '+('both sides' if not any(wins) else 'side '+('B' if wins[0] else 'A')))
    result.update(accepted=True,reason='improved on both sides')
    return result,prediction

def measure(a):
    sky=np.median(a[RING])
    z=a-sky
    weights=np.maximum(z[AP],0)
    center=None
    if weights.sum()>0:
        center=[f(np.dot(c[AP],weights)/weights.sum()) for c in (X,Y)]
    amp=np.sum(z*KERNEL)/np.sum(KERNEL**2)
    rms=np.sqrt(np.mean((z[CORE]-amp*KERNEL[CORE])**2))
    return dict(sky=f(sky),aperture=f(z[AP].sum()),centroid=center,coefficient=f(amp),residualRMS=f(rms))

def sample(blocks,bank):
    results=[]
    for i,(a,choice) in enumerate(zip(blocks,select(blocks,bank))):
        line,model=predict(a,choice,i==0)
        original=measure(a)
        corrected=measure(a-model)
        results.append(dict(line=line,original=original,corrected=corrected))
    return results

def assess(a,x,y,bank):
    grid=[(u,v) for v in range(14,111,12) for u in range(14,111,12) if (x-u)**2+(y-v)**2>=28**2]
    def patch(u,v):
        return np.asarray(a[v+Y,u+X],dtype='f8')
    if not np.isfinite(patch(x,y)).all():
        raise ValueError('Target patch unexpectedly incomplete')
    blocks=[patch(x,y)]+[patch(u,v) for u,v in grid if np.isfinite(patch(u,v)).all()]
    item,*neighbors=sample(np.stack(blocks),bank)
    item['grid']=dict(eligible=len(grid),usable=len(neighbors),accepted=sum(t['line']['accepted'] for t in neighbors))
    for method in ('original','corrected'):
        for metric in ('aperture','coefficient'):
            vals=np.array([r[method][metric] for r in neighbors])
            item[method][metric+'Grid']={'median':f(np.median(vals)),'scatter':f(mad(vals))}
    a,b=item['original'],item['corrected']
    p,q=a['centroid'],b['centroid']
    item['shift']=None if p is None or q is None else f(np.linalg.norm(np.subtract(p,q)))
    item['difference']=f(b['aperture']-a['aperture'])
    return item

def checks(bank):
    # A stripe, a compact object without a stripe, and a blank field.
    # No astronomical pixels enter these checks.
    rng=np.random.default_rng(372026)
    line=stripe(38,1,2)[0]
    noise=rng.normal(0,.01,X.shape)
    a=line+noise
    b=noise.copy()
    b[R2>25]=0
    examples=[a,a+KERNEL, b,b+KERNEL, np.zeros(X.shape)]
    ans=sample(np.stack(examples),bank)
    assert ans[0]['line']['accepted']
    assert not ans[2]['line']['accepted']
    assert ans[-1]['original']['centroid'] is None
    assert ans[-1]['corrected']['aperture']==0
    for i in [0,2]:
        one,two=ans[i],ans[i+1]
        assert {k:v for k,v in one['line'].items() if k!='mask'}==two['line']
        for key in ('original','corrected'):
            assert abs(two[key]['coefficient']-one[key]['coefficient']-1)<1e-7
            assert abs(two[key]['aperture']-one[key]['aperture']-KERNEL[AP].sum())<1e-7
    assert not (TRAIN&TEST).any() and not ((TRAIN|TEST|RING)&CORE).any()

def build(bank):
    pinned=inputs()
    r=read('public/data/revisit.json')
    rows=[]
    for src in r['records']:
        assert len(src['inputs'])==2 and all('public'+p['path'] in pinned for p in src['inputs'])
        pairs=[np.load(WEB/p['path'][1:],allow_pickle=False) for p in src['inputs']]
        pixels=np.concatenate(pairs)[:,::-1,:]
        assert pixels.shape==(4,128,128)
        for frame,epoch in zip(pixels,src['epochs']):
            item=assess(frame,src['x'],src['y'],bank)
            assert abs(item['original']['aperture']-epoch['apertures']['3']['sum'])<1e-6
            # Each comparison aperture tests its own stripe. Its scatter can change
            # even when the candidate at the study coordinate is rejected.
            if not item['line']['accepted']:
                assert all(item['original'][k]==item['corrected'][k] for k in ('sky','aperture','centroid','coefficient','residualRMS'))
            rows.append(dict(label=src['label'],date=epoch['date'],**item))
    assert len(rows)==20
    oct29,nov6=[r for r in rows if r['label']=='R'][-2:]
    contrast={k:f(nov6[k]['aperture']-oct29[k]['aperture']) for k in ['original','corrected']}
    contrast['difference']=f(contrast['corrected']-contrast['original'])
    return dict(task='W37',context='R18',plan='https://github.com/bnello2021/the-new-frontiers-project/blob/'+DRAFT+'/research/streak-plan.md',
        planSHA256=PLAN,inputs=pinned,units='Native array sums. Centers in pixels relative to the fixed coordinate, right and down positive.',
        maskKey={'.':'outside','H':'hidden center','t':'training annulus','s':'training background','A':'fit side A','B':'fit side B','v':'held out annulus','a':'test side A','b':'test side B'},
        primary='R, November 6 minus October 29, aperture radius 3 pixels. Difference is corrected minus original contrast.',
        contrast=contrast,accepted=sum(t['line']['accepted'] for t in rows),trials=len(rows),measurements=rows,
        limitations='A selected sensitivity check on coadds. The line is an extrapolation. A failed fit leaves the baseline unchanged. No PSF, per-exposure mask or calibrated uncertainty. Grid scatters describe local structure only.')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write',action='store_true',help='Save the measurements to the public evidence table.')
    parser.add_argument('--synthetic-only',action='store_true',help='Exercise controls without reading sky data.')
    args=parser.parse_args()
    bank=filters()
    checks(bank)
    print('Synthetic stripe, blank, central exclusion and signal preservation passed.',flush=True)
    if not args.synthetic_only:
        results=build(bank)
        target=WEB/'data/streak.json'
        text=json.dumps(results,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n'
        if args.write:
            target.write_text(text,encoding='utf8',newline='\n')
        elif target.read_text(encoding='utf8')!=text:
            raise ValueError('Evidence differs from the pinned result')
        print(results['trials'],'fits,',results['accepted'],'accepted. R contrast:',results['contrast'])
