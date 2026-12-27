"""Release one-pair, native-value cutouts and display previews for all gains and losses."""
from pathlib import Path
import argparse
import csv
import hashlib
import json
import numpy as np
from PIL import Image
from archive import HERE
from scenes import make, read, SLABS
from signals import normalize, add_features
from rank import HOLD


def release(folder,results,samples,public):
    flags=json.loads((public/'data/flags.json').read_text(encoding='utf8'))
    ids={f['id'] for f in flags}
    files={}
    output=public/'cutouts'
    output.mkdir(exist_ok=True,parents=True)
    for section in SLABS:
        entries,_,crop=make(folder,section)
        selected=[(x,y) for x,y in entries if f'{section}-{x:04d}-{y:04d}' in ids]
        for key,pix in crop(selected):
            # Stored in coadd array order. The PNG displays increasing y upward.
            p=output/(key+'.npy')
            np.save(p,pix.astype('<f4',copy=False),allow_pickle=False)
            files[key]=dict(path='/cutouts/'+p.name,bytes=p.stat().st_size,
                            sha256=hashlib.sha256(p.read_bytes()).hexdigest())
    assert set(files)==ids
    manifest=dict(shape=[2,128,128],dtype='<f4',unit='Native coadd science array. Check each source header for calibration.',
                  order='visit, source row, source column. Reverse the row axis to match display coordinates.',
                  display='Median subtract each date. Divide by 1.4826 times its median absolute deviation. The PNG uses clip(0.115 + 0.35 * asinh(z / 3), 0, 1).',
                  files=files)
    (public/'data/pixels.json').write_bytes((json.dumps(manifest,separators=(',',':'))+'\n').encode())
    with (results/'rank-test.csv').open(encoding='utf8') as f:
        changed={r['id']:r for r in csv.DictReader(f)
                 if r['condition']=='original' and r['base_hits']!=r['full_hits']}
    dest=public/'examples'
    dest.mkdir(exist_ok=True,parents=True)
    for section in HOLD:
        for row,sky in read(samples,section):
            if row['id'] not in changed:
                continue
            data,_,_,_=add_features(sky,row)
            base,_=normalize(sky[:,::-1,:])
            # Stacked original visits above the same two visits with injections.
            img=np.vstack((np.hstack(base),np.hstack(data)))
            shade=np.clip(.115+.35*np.arcsinh(img/3),0,1)
            Image.fromarray(np.uint8(np.round(shade*255))).save(dest/(row['id']+'.png'))
    print(len(files),'small raw pairs and',len(changed),'complete gain/loss examples')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('public',type=Path)
    p.add_argument('--results',type=Path,default=HERE/'results')
    p.add_argument('--samples',type=Path,default=HERE/'samples')
    args=p.parse_args()
    release(args.archive,args.results,args.samples,args.public)
