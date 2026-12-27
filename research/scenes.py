"""Deterministic non-overlapping Roman F158 scenes. Native bytes stay in array order."""
from __future__ import annotations
from pathlib import Path
import csv, json, math, argparse
from collections import Counter
import numpy as np
from archive import SOURCES, SLABS, read_strip

N = 128
SEED = 27122026
MARGIN = 100

def coords(tile, x, y):
    """Inverse TAN from the coadd's unrotated, left-handed WCS. Zero-based x and y."""
    w = SOURCES[tile+'0']['wcs']
    a, d = math.radians(w['ra_ref']), math.radians(w['dec_ref'])
    u = math.radians(-(x-w['x_ref'])*w['pixel_scale_ref'])
    v = math.radians((y-w['y_ref'])*w['pixel_scale_ref'])
    q = math.cos(d)-v*math.sin(d)
    return round(math.degrees(a+math.atan2(u,q))%360,8), round(math.degrees(math.atan2(math.sin(d)+v*math.cos(d),math.hypot(u,q))),8)

def make(folder, tile):
    y0,a = read_strip(folder,tile+"0")
    y1,b = read_strip(folder,tile+"1")
    assert y0==y1 and a.shape==b.shape
    assert SOURCES[tile+'0']['wcs']==SOURCES[tile+'1']['wcs']
    ystart=max(y0,MARGIN)
    xend = a.shape[1] - MARGIN
    entries = []
    misses = Counter()
    for y in range(ystart,min(y0+len(a),5000-MARGIN)-N+1,N):
        for x in range(MARGIN,xend-N+1,N):
            row = np.stack([im[y-y0:y-y0+N,x:x+N] for im in (a,b)])
            if not np.isfinite(row).all():
                misses['nonfinite']+=1
            elif np.any(np.median(np.abs(row-np.median(row,axis=(1,2),keepdims=True)),axis=(1,2))<=0):
                misses['flat']+=1
            else:
                entries.append((x,y))
    def crops(it):
        for x,y in it:
            label=f"{tile}-{x:04d}-{y:04d}"
            yield label, np.stack([im[y-y0:y-y0+N,x:x+N] for im in (a,b)])
    return entries, misses, crops

def sample(folder,tile,release):
    entries, misses, get = make(folder,tile)
    rng = np.random.default_rng(SEED + SLABS.index(tile))
    n = min(len(entries)//6*6,120)
    ids = rng.choice(len(entries),n,replace=False)
    plans = [(k,track) for k in (0,1,2) for track in (0,1)]*(n//6)
    rng.shuffle(plans)
    manifest = []
    scenes=[]
    for i,(key,data) in enumerate(get([entries[j] for j in ids])):
        x,y=entries[ids[i]]
        kind,track=plans[i]
        ra,dec = coords(tile,x+(N-1)/2,y+(N-1)/2)
        seed=int(rng.integers(1,2147483647))
        manifest.append(dict(id=key,tile=tile,row=i,x=x,y=y,ra=ra,dec=dec,kind=kind,track=track,seed=seed))
        scenes.append(data)
    release.mkdir(parents=True,exist_ok=True)
    np.save(release/(tile+'.npy'),np.array(scenes,dtype='<f4'),allow_pickle=False)
    (release/(tile+'.json')).write_text(json.dumps(manifest,indent=1)+'\n',encoding='utf8')
    print(tile, len(entries),"eligible",dict(misses),n,"selected")
    return manifest

def read(release,tile):
    records=json.loads((release/(tile+'.json')).read_text(encoding='utf8'))
    pixels=np.load(release/(tile+'.npy'),allow_pickle=False,mmap_mode="r")
    if pixels.shape != (len(records),2,N,N):
        raise ValueError('Unexpected shape')
    return zip(records,pixels,strict=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('dest',type=Path)
    parser.add_argument('--tiles',nargs='+',choices=SLABS,default=SLABS)
    q=parser.parse_args()
    for t in q.tiles:
        sample(q.source,t,q.dest)

