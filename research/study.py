"""Score controlled copies and all eligible unmodified windows. See plan.md."""
from pathlib import Path
import json, csv, argparse, hashlib
from collections import Counter
import numpy as np
from scenes import SLABS, N, coords, make, read
from detector import assign, observe, detect, pick, maxima, ridge_pair, line_mask, MATCH
from signals import normalize, add_features
from archive import HERE

OUTPUT=HERE/'results'
ARMNAMES=['baseline','separate','local','combined','random','discard','borrow','random_far']
def pack(trials,truth):
    out={}
    for key,proposals in trials.items():
        labels = assign(proposals,truth)
        out[key] = dict(hits=len(labels), misses=len(truth)-len(labels),
                     unmatched=len(proposals)-len(labels),B=int('B'in labels),
                     A=int('A'in labels),proposals=[[x,y,round(v,5)] for x,y,v in proposals])
    return out

def benchmark(review,raw):
    a,truth,d,detail=add_features(raw,review)
    methods,mask=detect(a,review['seed'])
    # Exploratory only. Added after the P1 preflight. Does not enter main contrast.
    # Replace locations hidden by a track with visit-two pixels in noise units.
    if mask.any():
        filled=a.copy()
        filled[0][mask]=a[1][mask]
        methods['borrow']=pick(maxima(ridge_pair(filled),1,4))
    else:
        methods['borrow']=methods['baseline']
    # A random candidate from the eligible distant set, given the same number of slots.
    rng=np.random.default_rng(review['seed']+1300)
    if len(methods['combined'])==2:
        first=methods['combined'][0]
        candidates=[p for p in maxima(ridge_pair(a),1,4)
                    if not mask[p[1],p[0]] and (p[0]-first[0])**2+(p[1]-first[1])**2>=28**2]
        methods['random_far']=[first,candidates[int(rng.integers(len(candidates)))]]
    else:
        methods['random_far']=methods['combined']
    return dict(**review,truth=truth,parameters=detail,distance=d,masked_px=int(mask.sum()),methods=pack(methods,truth))

def writerows(path,rows):
    with path.open('w',encoding='utf8',newline='')as stream:
        w=csv.DictWriter(stream,fieldnames=list(rows[0]),lineterminator='\n')
        w.writeheader()
        w.writerows(rows)

def controlled(tile,samples=HERE/'samples',output=OUTPUT):
    trials=[benchmark(row,raw) for row,raw in read(samples,tile)]
    output.mkdir(parents=True,exist_ok=True)
    (output/(tile+'-tests.json')).write_text(json.dumps(trials,separators=(',',':'))+'\n',encoding='utf8')
    print(tile,'controlled',len(trials),[sum(q['methods'][k]['hits'] for q in trials)for k in ARMNAMES],flush=True)
    return trials

def native(folder,tile,output=OUTPUT):
    entries,excluded,get=make(folder,tile)
    out=[]
    for i,(label,data) in enumerate(get(entries)):
        x,y=entries[i]
        ra,dec = coords(tile,x+(N-1)/2,y+(N-1)/2)
        stats=observe(normalize(data[:,::-1,:])[0])
        coordslist = stats.pop('reviews')
        voted='|'.join('%d,%d,%d'%(x,y,v) for x,y,v in coordslist)
        out.append(dict(id=label,tile=tile,ra=ra,dec=dec,**stats,xy_repeat=voted))
    output.mkdir(parents=True,exist_ok=True)
    writerows(output/(tile+'-native.csv'),out)
    (output/(tile+'-excluded.json')).write_text(json.dumps(dict(excluded))+'\n',encoding='utf8')
    print(tile,'unmodified',len(out),dict(excluded),sum(q['flag'] for q in out),'flagged',flush=True)
    return out

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tiles',nargs='+',choices=SLABS,default=SLABS)
    parser.add_argument('--archive',type=Path,help='Folder containing all ten .strip files to also repeat the full-window scan')
    parser.add_argument('--samples',type=Path,default=HERE/'samples')
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    print('Arm order:', *ARMNAMES)
    for key in args.tiles:
        controlled(key,args.samples,args.out)
        if args.archive:
            native(args.archive,key,args.out)

