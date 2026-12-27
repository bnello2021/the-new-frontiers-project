"""Two-visit proposal ranking. Fixed experiment, see rank-plan.md.
The fit only reads the three training sections. Evaluation has no optimizer.
"""
from pathlib import Path
import argparse
import json
import numpy as np
from detector import (line_mask, blur, maxima, ridge_pair, pick, nearby, MATCH,
                      RIDGE_MIN, assign)
from scenes import read
from signals import add_features
from study import HERE, writerows
from profile_test import remove_line
from paired import versions
TRAIN=('P1','P2','P3')
HOLD=('C1','C2')
PENALTY=.01
FIELDS=('peak','contrast','extent','core','elongation','concentration',
        'off_center','opposed','quadrupole','skew','companion')
Y,X=np.mgrid[-10:11,-10:11].astype('f8')
D=X**2+Y**2
W=np.exp(-.5*D/5.0**2)
U=(X+1j*Y)/np.sqrt(np.maximum(D,1))
Z=np.stack([np.real(U**h) for h in range(1,4)]+[np.imag(U**h) for h in range(1,4)])


def windows(image,x,y):
    # Edge exclusion in maxima guarantees the entire 21 x 21 support.
    v=blur(image,1.0)[y[:,None,None]+Y.astype(int),x[:,None,None]+X.astype(int)]
    return v.astype('f8')


def total(a):
    return np.sum(a,axis=(-2,-1))


def moments(v):
    # Independently estimate contrast, shape and continuity on each date.
    bg=np.median(v[:,D>=80],axis=1)
    s=np.maximum(v-bg[:,None,None],0)
    p=np.minimum(s,16)*W
    mass=total(p)+1e-6
    p=p/mass[:,None,None]
    aspect=total((X**2-Y**2)*p)
    cross=total(2*X*Y*p)
    extent=total(D*p)
    z=np.sum(p[:,None]*Z,axis=(2,3))
    moment=np.hypot(z[:,:3],z[:,3:])
    opposition=total(np.minimum(p,p[:,::-1,::-1]))
    vals=[np.arcsinh(s[:,D<=4].max(axis=1)),np.arcsinh(mass/20),
          np.sqrt(extent),np.arcsinh(s[:,10,10]),
          np.hypot(aspect,cross)/(extent+1e-6),total(p*(D<=6)),
          moment[:,0],opposition,moment[:,1],moment[:,2],
          np.arcsinh(s[:,(D>=16)&(D<=80)].max(axis=1))]
    return np.stack(vals,axis=1),np.sqrt(p)


def feature_set(v1,v2,prefix):
    a,p=moments(v1)
    b,q=moments(v2)
    f={prefix+'overlap':total(p*q)}
    for i,name in enumerate(FIELDS):
        f[prefix+name+'_low']=np.minimum(a[:,i],b[:,i])
        f[prefix+name+'_high']=np.maximum(a[:,i],b[:,i])
        f[prefix+name+'_gap']=np.abs(a[:,i]-b[:,i])
    return f


def extract(image):
    raw=maxima(ridge_pair(image),RIDGE_MIN,4)
    if not raw:
        return [],{}
    x,y=np.array([p[:2] for p in raw],dtype=int).T
    mask=line_mask(image[0])
    first,second=[windows(item,x,y) for item in image]
    features={'strength':np.arcsinh([p[2] for p in raw]),
              'on_line':mask[y,x].astype(float)}
    ordinary=feature_set(first,second,'')
    features.update(ordinary)
    adjusted=remove_line(image[0],mask)
    if adjusted is image[0]:
        corrected={'corrected_'+k:v for k,v in ordinary.items()}
    else:
        corrected=feature_set(windows(adjusted,x,y),second,'corrected_')
    return raw,{**features,**corrected}


def train_model(matrix,labels,names):
    # Balanced log loss with a quadratic penalty. A tiny Newton solve is
    # sufficient here. No score or hyperparameter selection on the test set.
    x=np.asarray(matrix,dtype='f8')
    y=np.asarray(labels,dtype='f8')
    mean=x.mean(axis=0)
    scale=np.maximum(x.std(axis=0),.00001)
    z=np.column_stack([np.ones(len(y)),(x-mean)/scale])
    weight=np.where(y,.5/y.sum(),.5/(1-y).sum())
    penalty=np.full(z.shape[1],PENALTY)
    penalty[0]=0
    w=np.zeros(z.shape[1])
    for _ in range(25):
        p=1/(1+np.exp(-np.clip(z@w,-45,45)))
        grad=z.T@(weight*(p-y))+penalty*w
        hess=z.T@((weight*p*(1-p))[:,None]*z)+np.diag(penalty)
        step=np.linalg.solve(hess,grad)
        w-=step
        if np.linalg.norm(step)<1e-10:
            break
    assert np.linalg.norm(grad)<1e-6
    # Publish the equivalent linear logit in the original feature units.
    coef=w[1:]/scale
    return {'bias':round(float(w[0]-mean@coef),9),
            'weights':{n:round(float(c),9) for n,c in zip(names,coef)}}


def fit(samples,dest):
    all_features=[]
    labels=[]
    for section in TRAIN:
        for row,sky in read(samples,section):
            image,truth,_,_=add_features(sky,row)
            peaks,feat=extract(image)
            if not peaks:
                continue
            labels.extend(nearby(p,truth.values(),MATCH) for p in peaks)
            all_features.append(feat)
    names=list(all_features[0])
    assert all(list(e)==names for e in all_features)
    def calculate(selected):
        rows=np.concatenate([np.stack([f[n]for n in selected],axis=1) for f in all_features])
        return train_model(rows,labels,selected)
    model={'sections':TRAIN,'windows':360,'positives':sum(labels),'proposals':len(labels),
           'l2':PENALTY,'raw':calculate([n for n in names if not n.startswith('corrected_')]),
           'full':calculate(names)}
    dest.mkdir(parents=True,exist_ok=True)
    (dest/'rank-model.json').write_bytes((json.dumps(model,indent=1)+'\n').encode())
    print(len(labels),'training proposals,',sum(labels),'positive')


def offers(image,model):
    peaks,feat=extract(image)
    base=pick(peaks)
    arms={'base':base}
    fallback={}
    for method in ('raw','full'):
        if not peaks:
            arms[method]=[]
            fallback[method]=0
            continue
        score=model[method]['bias']+sum(w*feat[n]for n,w in model[method]['weights'].items())
        order=np.argsort(-score,kind='stable')
        top=pick([peaks[i]for i in order],limit=len(base))
        fallback[method]=int(len(top)!=len(base))
        arms[method]=base if fallback[method] else top
    return arms,fallback


def evaluate(image,truth,model):
    arms,fallback=offers(image,model)
    result={k+'_fallback':v for k,v in fallback.items()}
    for name,points in arms.items():
        hit=assign(points,truth)
        result.update({name+'_A':int('A' in hit),name+'_B':int('B' in hit),
                       name+'_hits':len(hit),name+'_unmatched':len(points)-len(hit),
                       name+'_xy':'|'.join(f'{x},{y}' for x,y,_ in points)})
    return result


def test(samples,model,out):
    data=[]
    for t in HOLD:
        for row,sky in read(samples,t):
            original,truth,_,_=add_features(sky,row)
            versions_to_test=[('original',original,truth)]
            if row['kind']==2:
                versions_to_test.append(('solo',*versions(row,sky)[0]))
            for condition,image,target in versions_to_test:
                data.append(dict(id=row['id'],section=t,line=row['track'],kind=row['kind'],
                                  condition=condition,**evaluate(image,target,model)))
    assert len(data)==320
    writerows(out/'rank-test.csv',data)
    print('Test',[(k,sum(r[k+'_hits'] for r in data if r['condition']=='original'))
                  for k in ('base','raw','full')])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('mode',choices=['fit','test'])
    p.add_argument('out',type=Path)
    p.add_argument('--samples',type=Path,default=HERE/'samples')
    a=p.parse_args()
    a.out.mkdir(exist_ok=True,parents=True)
    if a.mode=='fit':
        fit(a.samples,a.out)
    else:
        test(a.samples,json.loads((a.out/'rank-model.json').read_text(encoding='utf8')),a.out)
