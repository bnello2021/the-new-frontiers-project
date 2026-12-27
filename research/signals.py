"""A small signal-recovery benchmark on observed pixels. No physical lens simulations."""
import numpy as np
from scenes import N

Y,X=np.mgrid[:N,:N].astype(np.float32)

def normalize(images):
    v=np.asarray(images,dtype=np.float32)
    sky=np.median(v,axis=(1,2),keepdims=True)
    sigma=1.4826*np.median(np.abs(v-sky),axis=(1,2),keepdims=True)
    if not np.isfinite(sigma).all() or np.any(sigma<=0):
        raise ValueError("Nonpositive or missing scatter")
    return (v-sky)/sigma,sigma.reshape(-1)

def add_features(pixels,row):
    # Coordinates increase right and DOWN in the displayed image.
    a,noise=normalize(pixels[:,::-1,:])
    rng=np.random.default_rng(row["seed"])
    points={}
    details={}
    x,y=map(float,rng.uniform(18,N-18,2))
    scale=np.sqrt(noise[0]*noise[1])
    def arc(x,y,name):
        theta=rng.uniform(-np.pi,np.pi)
        radius=rng.uniform(13,27)
        width=rng.uniform(1.4,2.1)
        std=rng.uniform(5.0,8.2)
        amp=rng.uniform(3,8) if name=='B' else rng.uniform(8,14)
        # Annular Gaussian with an angular taper. Widths include assumed image blur.
        u=(X-x)*np.cos(theta)+(Y-y)*np.sin(theta)+radius
        v=(Y-y)*np.cos(theta)-(X-x)*np.sin(theta)
        z=((np.hypot(u,v)-radius)/width)**2 + (np.arctan2(v,u)*radius/std)**2
        profile=np.exp(-0.5*z)*amp*scale
        for j in range(2):
            a[j] += profile/noise[j]
        points[name]=(x,y)
        details[name]=[float(s) for s in (theta,radius,width,std,amp)]
    if row['kind']>=1:
        arc(x,y,'B')
    if row['kind']==2:
        while True:
            u,v=map(float,rng.uniform(18,N-18,2))
            if 17 <= np.hypot(u-x,v-y) <= 64:
                break
        arc(u,v,'A')
    distance=None
    if row['track']:
        angle=rng.uniform(0,np.pi)
        # Uniform projected offset regardless of whether a target is present.
        mid=rng.uniform(-29,29)
        width=rng.uniform(0.95,1.85)
        strength=rng.uniform(5.5,16)
        f=lambda x,y:(x-63.5)*np.cos(angle)+(y-63.5)*np.sin(angle)-mid
        dist=f(X,Y)
        a[0] += np.exp(-0.5*(dist/width)**2)*strength
        distance=abs(float(f(x,y))) if row['kind'] else None
        details["line"]=[float(v)for v in (angle,mid,width,strength)]
    return a,points,distance,details

