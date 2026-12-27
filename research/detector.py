"""Transparent, fixed ridge/point detectors. Thresholds are engineering choices."""
import cv2 as cv
import numpy as np
from scenes import N
from signals import X,Y
from itertools import permutations
cv.setNumThreads(1)
GAP=11
ALT_GAP=28
MATCH=8
EDGE=10
RIDGE_MIN=1.0

def blur(a,s):
    return cv.GaussianBlur(a,(0,0),s,borderType=cv.BORDER_REFLECT_101)

def remap(v,x,y):
    return cv.remap(v,x.astype(np.float32),y.astype(np.float32),cv.INTER_LINEAR,borderMode=cv.BORDER_REFLECT_101)

def line_mask(one):
    # Identify narrow, long, positive ridges. Verify continuity and shoulders.
    cv.setRNGSeed(1703)
    z=blur(one,.85)
    edges=(255*((z-blur(one,4.2))>1.65)).astype('u1')
    lines=cv.HoughLinesP(edges,1,np.pi/180,threshold=41,minLineLength=63,maxLineGap=7)
    mask=np.zeros_like(edges)
    if lines is None:
        return mask.astype(bool)
    for x,y,u,v in lines[:,0]:
        dx,dy=float(u-x),float(v-y)
        length=np.hypot(dx,dy)
        lx,ly=dx/length,dy/length
        steps=np.linspace(0,length,64,dtype=np.float32)
        a,b=x+steps*lx,y+steps*ly
        q=np.arange(-7,8,dtype=np.float32)[:,None]
        r=remap(z,a[None,:]-q*ly,b[None,:]+q*lx)
        core=r[5:10].max(axis=0)
        sky=(r[:2].mean(axis=0)+r[-2:].mean(axis=0))*.5
        if np.mean(core-sky>2.0)<.75 or np.median(core-sky)<2.7:
            continue
        cv.line(mask,(round(x-lx*8),round(y-ly*8)),(round(u+lx*8),round(v+ly*8)),1,9)
    return mask.astype(bool)

def points(a, threshold=3.25):
    # The non-injected study simply asks if bright positions recur.
    z=blur(a,1.25)-blur(a,6.5)
    return maxima(z,threshold,5)

def maxima(z,threshold,r):
    u=(z==cv.dilate(z,np.ones((2*r+1,2*r+1),np.uint8))) & (z>=threshold)
    u[:EDGE]=False; u[-EDGE:]=False; u[:,:EDGE]=False; u[:,-EDGE:]=False
    ys,xs=np.where(u)
    peaks=sorted(((int(x),int(y),float(z[y,x]))for y,x in zip(ys,xs)),key=lambda k:(-k[2],k[1],k[0]))
    return peaks

def d2(a,b):
    return (a[0]-b[0])**2+(a[1]-b[1])**2

def nearby(p,peaks,r=3):
    return any(d2(p,q)<=r*r for q in peaks)

def observe(data):
    first,second=data
    a,b=points(first),points(second)
    mask=line_mask(first)
    left=[p for p in a if not mask[p[1],p[0]]]
    valid=[p for p in left if nearby(p,b)]
    restored=pick(left)
    outcome=[nearby(p,b) for p in restored]
    def offset(q,j):
        return (EDGE+(q[0]-EDGE+int(round(31*np.cos(j*np.pi/4))))%(N-2*EDGE),
                EDGE+(q[1]-EDGE+int(round(31*np.sin(j*np.pi/4))))%(N-2*EDGE))
    controls=sum(nearby(offset(p,j),b) for p in restored for j in range(8))
    return dict(flag=int(mask.any()),masked_px=int(mask.sum()),first_peaks=len(a),second_peaks=len(b),
                recurring=len(valid),recurring_separated=len(pick(valid,GAP,False,limit=40)),
                checked=len(restored),confirmed=sum(outcome),offset_hits=controls,offset_trials=8*len(restored),
                reviews=[(p[0],p[1],bool(match))for p,match in zip(restored,outcome)])

def ridge_pair(data):
    # Score sustained contrast along any of twelve short orientations.
    # Compare three locations along the axis with the two parallel shoulders.
    # Ignore the truth geometry and signal parameters entirely.
    a,b=data
    z=np.stack((blur(a,1.15),blur(b,1.15)),axis=-1)
    # Clip extreme stellar cores after smoothing to bound influence.
    z=np.minimum(z,20)
    best=np.zeros_like(a)
    for j in range(12):
        t=j*np.pi/12
        co,si=np.cos(t),np.sin(t)
        # 3 samples down a short ridge, each flanked at +/- 5 pixels.
        spans=[]
        for s in (-5,0,5):
            dx,dy=round(s*co),round(s*si)
            ux,uy=round(-5*si),round(5*co)
            center=np.roll(z,(-dy,-dx),(0,1))
            slope=np.maximum(np.roll(center,(-uy,-ux),(0,1)),np.roll(center,(uy,ux),(0,1)))
            spans.append(center-np.maximum(slope,0)*.78)
        lo=np.minimum(np.minimum(spans[0],spans[1]),spans[2])
        q=lo*.72+(spans[0]+spans[1]+spans[2])*(.28/3)
        # Require some support on both dates, but allow unequal depth.
        score=.66*np.minimum(q[:,:,0],q[:,:,1])+.17*(q[:,:,0]+q[:,:,1])
        best=np.maximum(best,score)
    best[:EDGE]=best[-EDGE:]=0;best[:,:EDGE]=best[:,-EDGE:]=0
    return best

def pick(proposals,gap=GAP,sham=False,seed=0,limit=2):
    out=[]
    for p in proposals:
        if all(d2(p,q)>=gap**2 for q in out):
            out.append(p)
            if len(out)==limit:break
    if sham and len(out)==2:
        # Select the highest scoring proposal close to a sham cue. Rotate the
        # alternative direction at fixed radius, imposing the same separation.
        a,b=out;dist=d2(a,b)**.5
        rng=np.random.default_rng(seed+12031)
        for _ in range(200):
            t=rng.uniform(0,2*np.pi)
            target=(a[0]+dist*np.cos(t),a[1]+dist*np.sin(t))
            if all(EDGE<=q<N-EDGE for q in target):
                break
        near=next((p for p in proposals if d2(p,a)>=gap**2 and d2(target,p)<=MATCH**2),None)
        out=[a,near] if near else [a]
    return out

def assign(proposals,truth,tol=MATCH):
    # Optimize one-to-one count, then minimize total squared distance.
    best=(0,0)
    labels=[]
    for slots in permutations(list(truth)+[None]*len(proposals),len(proposals)):
        feasible=[(label,d2(p,truth[label]))for p,label in zip(proposals,slots) if label is not None]
        if any(dist>tol*tol for label,dist in feasible):continue
        quality=(len(feasible),-sum(d for l,d in feasible))
        if quality>best:
            best=quality;labels=[x for x,_ in feasible]
    return labels

def detect(data,seed):
    mask=line_mask(data[0])
    score=ridge_pair(data)
    raw=maxima(score,RIDGE_MIN,4)
    # Drop only affected positions. Reuse the same response field for every arm.
    clean=[p for p in raw if not mask[p[1],p[0]]]
    return dict(baseline=pick(raw),separate=pick(raw,ALT_GAP),
                local=pick(clean),combined=pick(clean,ALT_GAP),
                random=pick(clean,ALT_GAP,True,seed),
                discard=[] if mask.any() else pick(raw)),mask

