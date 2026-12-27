"""Withhold a direction AND its opposite when estimating galaxy light.
All operations are on one observed date at a time. See sector-plan.md.
"""
import numpy as np
from detector import blur,remap
from signals import X,Y

N=96
R=44
THETA=np.arange(N,dtype='f8')*(2*np.pi/N)
A=np.column_stack((np.ones(N),np.cos(2*THETA),np.sin(2*THETA)))
U=np.arange(R+1)[:,None]*np.cos(THETA)
V=np.arange(R+1)[:,None]*np.sin(THETA)
# 12 undirected axes over pi. Nearest shared-axis angular distance in samples.
AXES=np.arange(0,N//2,4)
GAP=np.abs((np.arange(N)-AXES[:,None]+N//4)%(N//2)-N//4)
# Row 0 is the comparison fit with all angles. Remaining rows guard both ends.
ALLOWED=np.vstack((np.ones(N),GAP>=8)).astype('f8')
METHODS=('raw','median','all','guard')


def peak_one(image):
    """A rough center independent of injected geometry, using only the near core."""
    z=blur(image,2.)
    iy,ix=np.unravel_index(np.argmax(z[52:76,52:76]),(24,24))
    x,y=52+int(ix),52+int(iy)
    if z[y,x]<4:
        return None
    def shift(left,center,right):
        denom=2*center-left-right
        if denom<=0:
            return 0.
        return float(np.clip((right-left)*.5/denom,-.5,.5))
    return (x+shift(z[y,x-1],z[y,x],z[y,x+1]),
            y+shift(z[y-1,x],z[y,x],z[y+1,x]))


def ringfits(measurements):
    """Huber reweighting with a fixed transition at 1.5 robust noise units."""
    weights=ALLOWED[:,None,:]
    for i in range(4):
        left=A.T@(weights[:,:,:,None]*A)
        right=A.T@(weights*measurements)[:,:,:,None]
        coeff=np.linalg.solve(left,right)[...,0]
        if i<3:
            err=np.abs(measurements-coeff@A.T)
            weights=ALLOWED[:,None,:]*np.minimum(1,1.5/np.maximum(err,1.e-8))
    return coeff


def fits(img):
    peak=peak_one(img)
    if peak is None:
        return [img,img,img],None
    x,y=peak
    values=remap(img,U+x,V+y).astype('f8')
    coeff=ringfits(values)
    # Use 2π for sampling the data and π for the model. The guarded fit
    # interpolates between two adjacent axes, both excluding the test axis.
    dx,dy=X-x,Y-y
    rr=np.hypot(dx,dy)
    ok=rr<R
    r=rr[ok]
    ri=r.astype('i4')
    w=(r-ri)[:,None]
    taper=np.minimum(1,(R-r)/8)
    a=np.arctan2(dy[ok],dx[ok])%np.pi
    design=np.column_stack((np.ones(len(a)),np.cos(2*a),np.sin(2*a)))
    pos=a*(len(AXES)/np.pi)
    i=np.floor(pos).astype('i4')
    def predict(index):
        fit=(1-w)*coeff[index,ri]+w*coeff[index,ri+1]
        return (fit*design).sum(axis=1)
    g=(1-pos+i)*predict(1+i%len(AXES))+(pos-i)*predict(1+(i+1)%len(AXES))
    med=np.interp(r,np.arange(R+1),np.median(values,axis=1))
    frames=[]
    for light in (med,predict(0),g):
        frame=img.copy()
        frame[ok]-=(taper*np.maximum(0,light)).astype('f4')
        frames.append(frame)
    return frames,[round(x,3),round(y,3)]


def variants(pair):
    (a,u),(b,v)=map(fits,pair)
    return {name:view for name,view in zip(METHODS,[pair]+[np.stack(z) for z in zip(a,b)])},[u,v]
